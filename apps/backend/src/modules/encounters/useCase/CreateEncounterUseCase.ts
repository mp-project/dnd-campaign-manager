import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { CreateContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseEncounterFullDto } from "#src/modules/encounters/domain/dto/ResponseEncounterDto";
import { ENCOUNTER_ACTIONS } from "#src/modules/encounters/history/TrackedEncounter";
import type { EncounterContent, EncountersService } from "#src/modules/encounters/service/EncountersService";

/** Creates a encounter with its asset in one action. */
export class CreateEncounterUseCase extends CreateContentUseCase<EncounterContent, ResponseEncounterFullDto> {
  protected readonly action = ENCOUNTER_ACTIONS.create;
  protected readonly toResponse: (record: EncounterContent["record"], context: unknown, db: AppDatabase) => Promise<ResponseEncounterFullDto>;

  constructor(history: HistoryPort, writer: ContentWriter<EncounterContent>, service: EncountersService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toFullResponse(record, db);
  }
}
