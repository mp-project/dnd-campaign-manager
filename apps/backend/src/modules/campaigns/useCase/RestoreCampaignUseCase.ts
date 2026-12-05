import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { AppDatabase } from "#core/db/pool";
import { ConflictError, NotFoundError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import { CAMPAIGN_ACTIONS } from "#src/modules/campaigns/history/TrackedCampaign";
import type { CampaignPlanLimits } from "#src/modules/campaigns/service/CampaignPlanLimits";
import { CampaignsService } from "#src/modules/campaigns/service/CampaignsService";

type RestoreCampaignInput = { campaignId: string };

/**
 * Brings an archived campaign back into the lists and makes it writable again; whoever may
 * archive it may restore it. A campaign that isn't archived is a 409, and so is one the owner's
 * plan has no place for (`details.reason` `campaignLimit`).
 */
export class RestoreCampaignUseCase extends MutationUseCase<
  RestoreCampaignInput,
  void,
  { ownerUserId: string; activeLimit: number } | null
> {
  protected readonly action = CAMPAIGN_ACTIONS.restore;

  constructor(
    history: HistoryPort,
    private readonly campaignsService: CampaignsService,
    private readonly planLimits: CampaignPlanLimits,
  ) {
    super(history);
  }

  protected override async prepare(context: RequestContext, input: RestoreCampaignInput) {
    await this.campaignsService.requireActorId(context);
    // The owner never changes, so the plan can be read before the transaction.
    const campaign = await this.campaignsService.repository.findById(this.campaignsService.db, input.campaignId);

    return campaign
      ? { ownerUserId: campaign.ownerUserId, activeLimit: await this.planLimits.activeLimitOf(campaign.ownerUserId) }
      : null;
  }

  protected async authorize(
    context: RequestContext,
    input: RestoreCampaignInput,
    db: AppDatabase,
  ): Promise<Authorization> {
    await this.campaignsService.assertCanManage(context, input.campaignId, db);

    return authorized();
  }

  protected async perform(
    scope: ActionScope,
    _context: RequestContext,
    input: RestoreCampaignInput,
    owner: { ownerUserId: string; activeLimit: number } | null,
  ) {
    if (!owner) {
      throw new NotFoundError("Campaign not found");
    }

    const stored = await this.campaignsService.repository.findById(scope.tx, input.campaignId);

    if (stored?.archivedAt) {
      await this.planLimits.assertPlaceFree(scope.tx, owner.ownerUserId, owner.activeLimit);
    }

    // Its slug may have gone to another campaign of the owner meanwhile (409 naming the slug).
    await this.campaignsService.withSlugConflict(() =>
      scope.change(this.campaignsService.trackedCampaign, input.campaignId, (current) => {
        if (!current.archivedAt) {
          throw new ConflictError("Campaign is not archived");
        }

        return { set: { archivedAt: null } };
      }),
    );
  }
}
