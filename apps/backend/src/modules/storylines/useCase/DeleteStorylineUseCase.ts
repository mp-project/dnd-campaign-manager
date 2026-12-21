import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { ArchiveContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseStorylineDto } from "#src/modules/storylines/domain/dto/ResponseStorylineDto";
import { STORYLINE_ACTIONS } from "#src/modules/storylines/history/TrackedStoryline";
import type { StorylineContent, StorylinesService } from "#src/modules/storylines/service/StorylinesService";

/** Archives the storyline with its active scenes; it can be restored. */
export class DeleteStorylineUseCase extends ArchiveContentUseCase<StorylineContent, ResponseStorylineDto> {
  protected readonly action = STORYLINE_ACTIONS.delete;
  protected readonly toResponse: (record: StorylineContent["record"], context: unknown, db: AppDatabase) => Promise<ResponseStorylineDto>;

  constructor(history: HistoryPort, writer: ContentWriter<StorylineContent>, service: StorylinesService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toStorylineResponse(record, db);
  }
}
