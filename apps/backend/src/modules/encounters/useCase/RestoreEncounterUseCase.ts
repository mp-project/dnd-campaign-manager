import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { RestoreContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseEncounterFullDto } from "#src/modules/encounters/domain/dto/ResponseEncounterDto";
import { ENCOUNTER_ACTIONS } from "#src/modules/encounters/history/TrackedEncounter";
import type { EncounterContent, EncountersService } from "#src/modules/encounters/service/EncountersService";

/** Brings an archived encounter back. */
export class RestoreEncounterUseCase extends RestoreContentUseCase<EncounterContent, ResponseEncounterFullDto> {
  protected readonly action = ENCOUNTER_ACTIONS.restore;
  protected readonly toResponse: (record: EncounterContent["record"], context: unknown, db: AppDatabase) => Promise<ResponseEncounterFullDto>;

  constructor(history: HistoryPort, writer: ContentWriter<EncounterContent>, service: EncountersService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toFullResponse(record, db);
  }
}
