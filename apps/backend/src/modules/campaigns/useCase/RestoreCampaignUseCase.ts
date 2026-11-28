import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { AppDatabase } from "#core/db/pool";
import { ConflictError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import { CAMPAIGN_ACTIONS } from "#src/modules/campaigns/history/TrackedCampaign";
import { CampaignsService } from "#src/modules/campaigns/service/CampaignsService";

export type RestoreCampaignInput = { campaignId: string };

/**
 * Brings an archived campaign back into the lists and makes it writable again; whoever may
 * archive it may restore it. A campaign that isn't archived is a 409.
 */
export class RestoreCampaignUseCase extends MutationUseCase<RestoreCampaignInput, void> {
  protected readonly action = CAMPAIGN_ACTIONS.restore;

  constructor(
    history: HistoryPort,
    private readonly campaignsService: CampaignsService,
  ) {
    super(history);
  }

  protected override async prepare(context: RequestContext): Promise<void> {
    await this.campaignsService.requireActorId(context);
  }

  protected async authorize(
    context: RequestContext,
    input: RestoreCampaignInput,
    db: AppDatabase,
  ): Promise<Authorization> {
    await this.campaignsService.assertCanManage(context, input.campaignId, db);

    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: RestoreCampaignInput) {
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
