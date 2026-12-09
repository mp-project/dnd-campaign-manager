import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { CreateReputationAccountDto } from "#src/modules/reputation/domain/dto/CreateReputationAccountDto";
import type { ResponseReputationAccountDetailDto } from "#src/modules/reputation/domain/dto/ResponseReputationDto";
import { REPUTATION_ACTIONS } from "#src/modules/reputation/history/TrackedReputation";
import type { ReputationService } from "#src/modules/reputation/service/ReputationService";

type CreateInput = { campaignId: string; command: CreateReputationAccountDto };

/** Opens an account for a faction, person or region, optionally with a start value. */
export class CreateReputationAccountUseCase extends MutationUseCase<CreateInput, ResponseReputationAccountDetailDto> {
  protected readonly action = REPUTATION_ACTIONS.createAccount;

  constructor(
    history: HistoryPort,
    private readonly service: ReputationService,
  ) {
    super(history);
  }

  protected override async prepare(_context: RequestContext, input: CreateInput): Promise<void> {
    await this.service.assertEnabled(input.campaignId);
  }

  // The route lets only game master and editors of the campaign in.
  protected async authorize(): Promise<Authorization> {
    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: CreateInput) {
    const account = await this.service.createAccount(scope, input.campaignId, input.command);

    return this.service.toAccountDetail(account, scope.tx);
  }
}
