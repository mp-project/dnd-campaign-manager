import { NotFoundError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";
import type { RequestCampaignDto } from "#src/modules/campaigns/domain/dto/RequestCampaignDto";
import {
  type ResponseCampaignListDto,
  toCampaignListResponse,
} from "#src/modules/campaigns/domain/dto/ResponseCampaignDto";
import type { CampaignPlanLimits } from "#src/modules/campaigns/service/CampaignPlanLimits";
import { CampaignsService } from "#src/modules/campaigns/service/CampaignsService";

export class ListCampaignsUseCase {
  constructor(
    private readonly campaignsService: CampaignsService,
    private readonly planLimits: CampaignPlanLimits,
  ) {}

  async execute(
    context: RequestContext,
    filter: RequestCampaignDto["listQuery"],
  ): Promise<ResponseCampaignListDto> {
    const { db, repository } = this.campaignsService;
    const actorId = await this.campaignsService.requireActorId(context);
    const targetUserId = await this.resolveTargetUserId(context, actorId, filter.userId);

    const listFilter: RequestCampaignDto["listQuery"] = {
      ...filter,
      userId: undefined,
    };

    // One after the other: a request holds one pool connection (see `AssetsService.accessFor`).
    const items = await repository.listForActor(db, targetUserId, listFilter);
    const total = await repository.countForActor(db, targetUserId, listFilter);

    // With a search, each campaign says why it fits (its name or a member).
    const matches = filter.search
      ? await repository.findSearchMatches(db, items.map((item) => item.campaign.id), filter.search)
      : undefined;

    const readOnly = await this.planLimits.readOnlyStates(items.map((item) => item.campaign));

    return toCampaignListResponse(
      items.map((item) => ({
        ...this.campaignsService.attachEffectivePermissions(context, item),
        readOnly: readOnly.get(item.campaign.id) ?? null,
      })),
      filter.limit,
      total,
      matches,
    );
  }

  /**
   * Only system admins may list another user's campaigns; everyone else gets a 404.
   */
  private async resolveTargetUserId(
    context: RequestContext,
    actorId: string,
    requestedUserId?: string,
  ): Promise<string> {
    if (!requestedUserId) {
      return actorId;
    }

    const requestedUser =
      await this.campaignsService.usersDependencies.useCases.getOneUserBy.execute({
        userId: requestedUserId,
      });

    if (!requestedUser) {
      throw new NotFoundError("Campaign not found");
    }

    if (requestedUserId !== actorId && !isSysAdminRole(context.systemRole)) {
      throw new NotFoundError("Campaign not found");
    }

    return requestedUserId;
  }
}
