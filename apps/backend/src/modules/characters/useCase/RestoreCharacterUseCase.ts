import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { RestoreContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseCharacterFullDto } from "#src/modules/characters/domain/dto/ResponseCharacterDto";
import { CHARACTER_ACTIONS } from "#src/modules/characters/history/TrackedCharacter";
import type { CharacterContent, CharactersService } from "#src/modules/characters/service/CharactersService";

/** Brings an archived character back. */
export class RestoreCharacterUseCase extends RestoreContentUseCase<CharacterContent, ResponseCharacterFullDto> {
  protected readonly action = CHARACTER_ACTIONS.restore;
  protected readonly toResponse: (
    record: CharacterContent["record"],
    context: RequestContext,
    db: AppDatabase,
  ) => Promise<ResponseCharacterFullDto>;

  constructor(history: HistoryPort, writer: ContentWriter<CharacterContent>, service: CharactersService) {
    super(history, writer);
    this.toResponse = (record, context, db) => service.toWriteResponse(record, context, db);
  }
}
