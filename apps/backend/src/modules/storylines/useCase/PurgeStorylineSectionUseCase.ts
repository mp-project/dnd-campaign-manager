import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { StorylineLifecycleCommandDto } from "#src/modules/storylines/domain/dto/UpdateStorylineDto";
import { STORYLINE_ACTIONS } from "#src/modules/storylines/history/TrackedStoryline";
import type { StorylinesService } from "#src/modules/storylines/service/StorylinesService";

type PurgeStorylineSectionInput = {
  campaignId: string;
  storylineId: string;
  sectionId: string;
  command: StorylineLifecycleCommandDto;
};

/**
 * Deletes a scene for good, active or archived, only while no connection touches it and nothing
 * uses or links it (409 otherwise). No undo.
 */
export class PurgeStorylineSectionUseCase extends MutationUseCase<PurgeStorylineSectionInput, void> {
  protected readonly action = STORYLINE_ACTIONS.purgeSection;

  constructor(
    history: HistoryPort,
    private readonly service: StorylinesService,
  ) {
    super(history);
  }

  protected async authorize(context: RequestContext, input: PurgeStorylineSectionInput, db: AppDatabase): Promise<Authorization> {
    await this.service.sectionWriter.assertCanWrite(context, input.campaignId, db);

    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: PurgeStorylineSectionInput): Promise<void> {
    const found = await this.service.requireCampaignSection(scope.tx, input);

    await this.service.purgeSection(scope, { found, expectedAssetVersion: input.command.expectedAssetVersion });
  }
}
