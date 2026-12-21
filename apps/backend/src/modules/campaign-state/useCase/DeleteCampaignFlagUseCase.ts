import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { CAMPAIGN_FLAG_ACTIONS } from "#src/modules/campaign-state/history/TrackedCampaignFlag";
import type { CampaignStateService } from "#src/modules/campaign-state/service/CampaignStateService";

type DeleteCampaignFlagInput = { campaignId: string; flagId: string; expectedVersion: number };

/** Deletes a story flag nothing names any more (409 `flagInUse` otherwise). No undo. */
export class DeleteCampaignFlagUseCase extends MutationUseCase<DeleteCampaignFlagInput, void> {
  protected readonly action = CAMPAIGN_FLAG_ACTIONS.delete;

  constructor(
    history: HistoryPort,
    private readonly service: CampaignStateService,
  ) {
    super(history);
  }

  // The route lets only game master and editors of the campaign in.
  protected async authorize(): Promise<Authorization> {
    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: DeleteCampaignFlagInput): Promise<void> {
    await this.service.deleteFlag(scope, input);
  }
}
