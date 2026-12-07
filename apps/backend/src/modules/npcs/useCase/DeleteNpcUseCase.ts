import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { ArchiveContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseNpcFullDto } from "#src/modules/npcs/domain/dto/ResponseNpcDto";
import { NPC_ACTIONS } from "#src/modules/npcs/history/TrackedNpc";
import type { NpcContent, NpcsService } from "#src/modules/npcs/service/NpcsService";

/** Archives the person; it can be restored. */
export class DeleteNpcUseCase extends ArchiveContentUseCase<NpcContent, ResponseNpcFullDto> {
  protected readonly action = NPC_ACTIONS.delete;
  protected readonly toResponse: (record: NpcContent["record"], context: unknown, db: AppDatabase) => Promise<ResponseNpcFullDto>;

  constructor(history: HistoryPort, writer: ContentWriter<NpcContent>, service: NpcsService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toFullResponse(record, db);
  }
}
