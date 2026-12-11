import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { UpdateContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseStorylineSectionDto } from "#src/modules/storylines/domain/dto/ResponseStorylineSectionDto";
import { STORYLINE_ACTIONS } from "#src/modules/storylines/history/TrackedStoryline";
import type { StorylineSectionContent, StorylinesService } from "#src/modules/storylines/service/StorylinesService";

/** Changes the scene and its asset fields; `merged` names the fields that kept a newer value. */
export class UpdateStorylineSectionUseCase extends UpdateContentUseCase<StorylineSectionContent, ResponseStorylineSectionDto> {
  protected readonly action = STORYLINE_ACTIONS.updateSection;
  protected readonly toResponse: (record: StorylineSectionContent["record"], context: unknown, db: AppDatabase) => Promise<ResponseStorylineSectionDto>;

  constructor(history: HistoryPort, writer: ContentWriter<StorylineSectionContent>, service: StorylinesService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toSectionResponse(record, db);
  }
}
