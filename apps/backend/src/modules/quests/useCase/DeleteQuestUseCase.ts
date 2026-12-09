import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { ArchiveContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseQuestFullDto } from "#src/modules/quests/domain/dto/ResponseQuestDto";
import { QUEST_ACTIONS } from "#src/modules/quests/history/TrackedQuest";
import type { QuestContent, QuestsService } from "#src/modules/quests/service/QuestsService";

/** Archives the quest; it can be restored. */
export class DeleteQuestUseCase extends ArchiveContentUseCase<QuestContent, ResponseQuestFullDto> {
  protected readonly action = QUEST_ACTIONS.delete;
  protected readonly toResponse: (record: QuestContent["record"], context: unknown, db: AppDatabase) => Promise<ResponseQuestFullDto>;

  constructor(history: HistoryPort, writer: ContentWriter<QuestContent>, service: QuestsService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toFullResponse(record, db);
  }
}
