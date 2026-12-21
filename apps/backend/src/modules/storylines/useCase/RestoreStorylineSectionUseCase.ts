import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { RestoreContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseStorylineSectionDto } from "#src/modules/storylines/domain/dto/ResponseStorylineSectionDto";
import { STORYLINE_ACTIONS } from "#src/modules/storylines/history/TrackedStoryline";
import type { StorylineSectionContent, StorylinesService } from "#src/modules/storylines/service/StorylinesService";

/** Brings an archived scene back, unless its storyline is archived. */
export class RestoreStorylineSectionUseCase extends RestoreContentUseCase<StorylineSectionContent, ResponseStorylineSectionDto> {
  protected readonly action = STORYLINE_ACTIONS.restoreSection;
  protected readonly toResponse: (record: StorylineSectionContent["record"], context: unknown, db: AppDatabase) => Promise<ResponseStorylineSectionDto>;

  constructor(history: HistoryPort, writer: ContentWriter<StorylineSectionContent>, service: StorylinesService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toSectionResponse(record, db);
  }
}
