import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { ResponseQuestStateDto } from "#src/modules/quests/domain/dto/ResponseQuestDto";
import type { ChangeQuestStateDto } from "#src/modules/quests/domain/dto/UpdateQuestDto";
import { QUEST_ACTIONS } from "#src/modules/quests/history/TrackedQuest";
import type { QuestsService } from "#src/modules/quests/service/QuestsService";

type ChangeStateInput = { campaignId: string; questId: string; command: ChangeQuestStateDto };

/**
 * Moves the quest to another state; reaching or leaving an outcome books or takes back the group's
 * reputation in the same action.
 */
export class ChangeQuestStateUseCase extends MutationUseCase<ChangeStateInput, ResponseQuestStateDto> {
  protected readonly action = QUEST_ACTIONS.changeState;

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

  protected async perform(scope: ActionScope, _context: RequestContext, input: ChangeStateInput) {
    const found = await this.service.requireCampaignQuest(scope.tx, input);
    const reputation = await this.service.changeState(scope, found, input.command);
    const response = await this.service.toFullResponse(await this.service.requireQuest(scope.tx, found.quest.id), scope.tx);

    return { ...response, reputation };
  }
}
