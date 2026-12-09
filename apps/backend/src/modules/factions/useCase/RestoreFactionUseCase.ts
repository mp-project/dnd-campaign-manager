import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { RestoreContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseFactionFullDto } from "#src/modules/factions/domain/dto/ResponseFactionDto";
import { FACTION_ACTIONS } from "#src/modules/factions/history/TrackedFaction";
import type { FactionContent, FactionsService } from "#src/modules/factions/service/FactionsService";

/** Brings an archived faction back. */
export class RestoreFactionUseCase extends RestoreContentUseCase<FactionContent, ResponseFactionFullDto> {
  protected readonly action = FACTION_ACTIONS.restore;
  protected readonly toResponse: (record: FactionContent["record"], context: unknown, db: AppDatabase) => Promise<ResponseFactionFullDto>;

  constructor(history: HistoryPort, writer: ContentWriter<FactionContent>, service: FactionsService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toFullResponse(record, db);
  }
}
