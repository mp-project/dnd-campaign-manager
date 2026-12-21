import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { UpdateContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseStorylineDto } from "#src/modules/storylines/domain/dto/ResponseStorylineDto";
import { STORYLINE_ACTIONS } from "#src/modules/storylines/history/TrackedStoryline";
import type { StorylineContent, StorylinesService } from "#src/modules/storylines/service/StorylinesService";

/** Changes the storyline, its acts and connections and its asset fields; `merged` names the fields that kept a newer value. */
export class UpdateStorylineUseCase extends UpdateContentUseCase<StorylineContent, ResponseStorylineDto> {
  protected readonly action = STORYLINE_ACTIONS.update;
  protected readonly toResponse: (record: StorylineContent["record"], context: unknown, db: AppDatabase) => Promise<ResponseStorylineDto>;

  constructor(history: HistoryPort, writer: ContentWriter<StorylineContent>, service: StorylinesService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toStorylineResponse(record, db);
  }
}
