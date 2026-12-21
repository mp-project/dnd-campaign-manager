import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import {
  type ResponseSessionFullDto,
  toSessionFullResponse,
} from "#src/modules/sessions/domain/dto/ResponseSessionDto";
import type { CloseSessionDto } from "#src/modules/sessions/domain/dto/CloseSessionDto";
import { SESSION_ACTIONS } from "#src/modules/sessions/history/TrackedSession";
import type { SessionPath, SessionsService } from "#src/modules/sessions/service/SessionsService";

type CloseInput = SessionPath & { command: CloseSessionDto };

/** Closes a played session; closing and sharing the protocol are not undone through the history. */
export class CloseSessionUseCase extends MutationUseCase<CloseInput, ResponseSessionFullDto> {
  protected readonly action = SESSION_ACTIONS.close;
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

  protected async perform(scope: ActionScope, context: RequestContext, input: CloseInput) {
    const found = await this.service.requireCampaignSession(scope.tx, input);

    await this.service.close(scope, found, input.command, new Date());

    const record = await this.service.requireSession(scope.tx, found.session.id);

    return toSessionFullResponse(record, await this.service.fullExtrasOf(record, context.actorId ?? null, scope.tx));
  }
}
