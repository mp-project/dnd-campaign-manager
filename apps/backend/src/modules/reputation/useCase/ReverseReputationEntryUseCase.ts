import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { ReverseReputationEntryDto } from "#src/modules/reputation/domain/dto/AdjustReputationDto";
import type { ResponseReputationAccountDetailDto } from "#src/modules/reputation/domain/dto/ResponseReputationDto";
import { REPUTATION_ACTIONS } from "#src/modules/reputation/history/TrackedReputation";
import type { ReputationService } from "#src/modules/reputation/service/ReputationService";

type ReverseInput = { campaignId: string; accountId: string; entryId: string; command: ReverseReputationEntryDto };

/** Takes a change back with the opposite change; the old entry stays and is marked. */
export class ReverseReputationEntryUseCase extends MutationUseCase<ReverseInput, ResponseReputationAccountDetailDto> {
  protected readonly action = REPUTATION_ACTIONS.reverse;

  constructor(
    history: HistoryPort,
    private readonly service: ReputationService,
  ) {
    super(history);
  }

  protected override async prepare(_context: RequestContext, input: ReverseInput): Promise<void> {
    await this.service.assertEnabled(input.campaignId);
  }

  // The route lets only game master and editors of the campaign in.
  protected async authorize(): Promise<Authorization> {
    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: ReverseInput) {
    const account = await this.service.requireAccount(scope.tx, input.campaignId, input.accountId);
    await this.service.reverse(scope, account, input.entryId, input.command.note ?? null);

    return this.service.toAccountDetail(account, scope.tx);
  }
}
