import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { UpdateContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseNpcFullDto } from "#src/modules/npcs/domain/dto/ResponseNpcDto";
import { NPC_ACTIONS } from "#src/modules/npcs/history/TrackedNpc";
import type { NpcContent, NpcsService } from "#src/modules/npcs/service/NpcsService";

/** Changes the person and its asset fields; `merged` names the fields that kept a newer value. */
export class UpdateNpcUseCase extends UpdateContentUseCase<NpcContent, ResponseNpcFullDto> {
  protected readonly action = NPC_ACTIONS.update;
  protected readonly toResponse: (record: NpcContent["record"], context: unknown, db: AppDatabase) => Promise<ResponseNpcFullDto>;

  constructor(history: HistoryPort, writer: ContentWriter<NpcContent>, service: NpcsService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toFullResponse(record, db);
  }
}
