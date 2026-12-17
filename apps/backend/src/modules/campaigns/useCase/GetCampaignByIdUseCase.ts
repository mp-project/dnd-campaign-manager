import type { RequestContext } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";
import {
  type ResponseCampaignDto,
  toCampaignResponse,
} from "#src/modules/campaigns/domain/dto/ResponseCampaignDto";
import type { CampaignPlanLimits } from "#src/modules/campaigns/service/CampaignPlanLimits";
import { CampaignsService } from "#src/modules/campaigns/service/CampaignsService";

export class GetCampaignByIdUseCase {
  constructor(
    private readonly campaignsService: CampaignsService,
    private readonly planLimits: CampaignPlanLimits,
  ) {}

  async execute(context: RequestContext, campaignId: string): Promise<ResponseCampaignDto> {
    const actorId = await this.campaignsService.requireActorId(context);
    const { campaign, membership } = await this.campaignsService.loadReadableCampaign(
      context,
      actorId,
      campaignId,
    );

    const aggregate = this.campaignsService.buildAggregate(context, campaign, membership);
    const readOnly = (await this.planLimits.readOnlyStates([campaign])).get(campaign.id) ?? null;
    // An administrator outside the campaign reads it as a support view until changes are unlocked.
    const support =
      aggregate.role === null &&
      campaign.kind === "CAMPAIGN" &&
      isSysAdminRole(context.systemRole) &&
      !context.supportEdits?.includes(campaign.id);

    return toCampaignResponse({ ...aggregate, readOnly: readOnly ?? (support ? "SUPPORT" : null) });
  }
}
