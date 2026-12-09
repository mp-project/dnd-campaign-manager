import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { CreateContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseQuestFullDto } from "#src/modules/quests/domain/dto/ResponseQuestDto";
import { QUEST_ACTIONS } from "#src/modules/quests/history/TrackedQuest";
import type { QuestContent, QuestsService } from "#src/modules/quests/service/QuestsService";

/** Creates a quest with its asset in one action. */
export class CreateQuestUseCase extends CreateContentUseCase<QuestContent, ResponseQuestFullDto> {
  protected readonly action = QUEST_ACTIONS.create;
  protected readonly toResponse: (record: QuestContent["record"], context: unknown, db: AppDatabase) => Promise<ResponseQuestFullDto>;

  constructor(history: HistoryPort, writer: ContentWriter<QuestContent>, service: QuestsService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toFullResponse(record, db);
  }
}
