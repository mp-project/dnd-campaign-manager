import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { ResponseQuestFullDto } from "#src/modules/quests/domain/dto/ResponseQuestDto";
import { QUEST_ACTIONS } from "#src/modules/quests/history/TrackedQuest";
import type { QuestsService } from "#src/modules/quests/service/QuestsService";

type RerunInput = { campaignId: string; questId: string; expectedVersion: number };

/** Offers a finished repeatable quest again; what earlier runs booked stays. */
export class RerunQuestUseCase extends MutationUseCase<RerunInput, ResponseQuestFullDto> {
  protected readonly action = QUEST_ACTIONS.rerun;

  constructor(
    history: HistoryPort,
    private readonly service: QuestsService,
  ) {
    super(history);
  }

  // The route lets only game master and editors of the campaign in.
  protected async authorize(): Promise<Authorization> {
    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: RerunInput) {
    const found = await this.service.requireCampaignQuest(scope.tx, input);
    await this.service.rerun(scope, found, input.expectedVersion);

    return this.service.toFullResponse(await this.service.requireQuest(scope.tx, found.quest.id), scope.tx);
  }
}
