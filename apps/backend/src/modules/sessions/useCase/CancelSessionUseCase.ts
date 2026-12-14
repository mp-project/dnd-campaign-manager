import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import {
  type ResponseSessionFullDto,
  toSessionFullResponse,
} from "#src/modules/sessions/domain/dto/ResponseSessionDto";
import type { CancelSessionDto } from "#src/modules/sessions/domain/dto/UpdateSessionDto";
import { SESSION_ACTIONS } from "#src/modules/sessions/history/TrackedSession";
import type { SessionPath, SessionsService } from "#src/modules/sessions/service/SessionsService";

type CancelInput = SessionPath & { command: CancelSessionDto };

/** Calls the session off for good; the participants of an invited session are told. What people were told isn't undone. */
export class CancelSessionUseCase extends MutationUseCase<CancelInput, ResponseSessionFullDto> {
  protected readonly action = SESSION_ACTIONS.cancel;
  protected override readonly revertible = false;

  constructor(
    history: HistoryPort,
    private readonly service: SessionsService,
  ) {
    super(history);
  }

  // The route lets only game master and editors of the campaign in.
  protected async authorize(): Promise<Authorization> {
    return authorized();
  }

  protected async perform(scope: ActionScope, context: RequestContext, input: CancelInput) {
    const found = await this.service.requireCampaignSession(scope.tx, input);

    await this.service.cancel(scope, found, input.command, new Date());

    const record = await this.service.requireSession(scope.tx, found.session.id);

    return toSessionFullResponse(record, await this.service.fullExtrasOf(record, context.actorId ?? null, scope.tx));
  }
}
