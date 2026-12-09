import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { AdjustReputationDto } from "#src/modules/reputation/domain/dto/AdjustReputationDto";
import type { ResponseReputationAccountDetailDto } from "#src/modules/reputation/domain/dto/ResponseReputationDto";
import { REPUTATION_ACTIONS } from "#src/modules/reputation/history/TrackedReputation";
import type { ReputationService } from "#src/modules/reputation/service/ReputationService";

type AdjustInput = { campaignId: string; accountId: string; command: AdjustReputationDto };

/** A change by hand with its reason; several at the same time all count, one after the other. */
export class AdjustReputationUseCase extends MutationUseCase<AdjustInput, ResponseReputationAccountDetailDto> {
  protected readonly action = REPUTATION_ACTIONS.adjust;

  constructor(
    history: HistoryPort,
    private readonly service: ReputationService,
  ) {
    super(history);
  }

  protected override async prepare(_context: RequestContext, input: AdjustInput): Promise<void> {
    await this.service.assertEnabled(input.campaignId);
  }

  // The route lets only game master and editors of the campaign in.
  protected async authorize(): Promise<Authorization> {
    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: AdjustInput) {
    const account = await this.service.requireAccount(scope.tx, input.campaignId, input.accountId);
    await this.service.book(scope, account, { delta: input.command.delta, source: "MANUAL", note: input.command.note });

    return this.service.toAccountDetail(account, scope.tx);
  }
}
