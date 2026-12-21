import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { UpdateContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseCharacterFullDto } from "#src/modules/characters/domain/dto/ResponseCharacterDto";
import { CHARACTER_ACTIONS } from "#src/modules/characters/history/TrackedCharacter";
import type { CharacterContent, CharactersService } from "#src/modules/characters/service/CharactersService";

/** Changes the character and its asset fields; `merged` names the fields that kept a newer value. */
export class UpdateCharacterUseCase extends UpdateContentUseCase<CharacterContent, ResponseCharacterFullDto> {
  protected readonly action = CHARACTER_ACTIONS.update;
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
