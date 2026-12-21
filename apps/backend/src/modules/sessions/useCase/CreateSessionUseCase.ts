import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { CreateContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseSessionFullDto } from "#src/modules/sessions/domain/dto/ResponseSessionDto";
import { SESSION_ACTIONS } from "#src/modules/sessions/history/TrackedSession";
import type { SessionContent, SessionsService } from "#src/modules/sessions/service/SessionsService";
import { toSessionFullResponse } from "#src/modules/sessions/domain/dto/ResponseSessionDto";

/** Plans a session with its asset in one action, as a draft. */
export class CreateSessionUseCase extends CreateContentUseCase<SessionContent, ResponseSessionFullDto> {
  protected readonly action = SESSION_ACTIONS.create;
  protected readonly toResponse: (
    record: SessionContent["record"],
    context: RequestContext,
    db: AppDatabase,
  ) => Promise<ResponseSessionFullDto>;

  constructor(history: HistoryPort, writer: ContentWriter<SessionContent>, service: SessionsService) {
    super(history, writer);
    this.toResponse = async (record, context, db) =>
      toSessionFullResponse(record, await service.fullExtrasOf(record, context.actorId ?? null, db));
  }
}
