import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { REPUTATION_ACTIONS } from "#src/modules/reputation/history/TrackedReputation";
import type { ReputationService, TakenOverEntry } from "#src/modules/reputation/service/ReputationService";

type TakeOverInput =
  | { campaignId: string; account: { id: string; subjectAssetId: string }; entries?: undefined }
  | { campaignId: string; entries: readonly TakenOverEntry[]; account?: undefined };

/**
 * The campaign import's reputation, as exported: an account (without a start entry, whether the
 * campaign keeps a reputation or not), or the changes in one action. Answers export id → new id.
 */
export class TakeOverReputationUseCase extends MutationUseCase<TakeOverInput, Map<string, string>> {
  protected readonly action = REPUTATION_ACTIONS.takeOver;

  constructor(
    history: HistoryPort,
    private readonly service: ReputationService,
  ) {
    super(history);
  }

  protected async authorize(): Promise<Authorization> {
    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: TakeOverInput): Promise<Map<string, string>> {
    if (input.entries) return this.service.takeOver(scope, input.campaignId, input.entries);
    const account = await this.service.createAccount(scope, input.campaignId, { subjectAssetId: input.account.subjectAssetId, points: 0 });

    return new Map([[input.account.id, account.id]]);
  }
}
