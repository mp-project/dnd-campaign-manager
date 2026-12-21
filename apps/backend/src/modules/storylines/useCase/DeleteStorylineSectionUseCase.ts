import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { ArchiveContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseStorylineSectionDto } from "#src/modules/storylines/domain/dto/ResponseStorylineSectionDto";
import { STORYLINE_ACTIONS } from "#src/modules/storylines/history/TrackedStoryline";
import type { StorylineSectionContent, StorylinesService } from "#src/modules/storylines/service/StorylinesService";

/** Archives a scene no connection touches; it can be restored. */
export class DeleteStorylineSectionUseCase extends ArchiveContentUseCase<StorylineSectionContent, ResponseStorylineSectionDto> {
  protected readonly action = STORYLINE_ACTIONS.deleteSection;
  protected readonly toResponse: (record: StorylineSectionContent["record"], context: unknown, db: AppDatabase) => Promise<ResponseStorylineSectionDto>;

  constructor(history: HistoryPort, writer: ContentWriter<StorylineSectionContent>, service: StorylinesService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toSectionResponse(record, db);
  }
}
