import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { ACTION_EVENTS } from "#core/log/catalog/index";
import { actionNames } from "#core/log/events/index";
import { SCENE_EFFECT_APPLIED_EVENT } from "#src/modules/game-table/events/PublishSceneEffectHandler";
import type { ResponseGameTableDto } from "#src/modules/game-table/domain/dto/ResponseGameTableDto";
import type { ApplySceneEffectDto } from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { GameTableService } from "#src/modules/game-table/service/GameTableService";

type ApplyInput = { campaignId: string; visitId: string; effectKey: string; command: ApplySceneEffectDto };

/**
 * Takes over one effect of a scene. Undoing the action in the history would leave the visit's mark
 * behind, so it isn't offered there; flag, quest, reputation and item are changed back where they live.
 */
export class ApplySceneEffectUseCase extends MutationUseCase<ApplyInput, ResponseGameTableDto> {
  protected readonly action = actionNames(ACTION_EVENTS.session).applySceneEffect;
  protected override readonly revertible = false;

  constructor(
    history: HistoryPort,
    private readonly service: GameTableService,
  ) {
    super(history);
  }

  protected async authorize(): Promise<Authorization> {
    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: ApplyInput) {
    await this.service.applyEffect(scope, input.campaignId, input, input.command);
    scope.emit({ name: SCENE_EFFECT_APPLIED_EVENT, campaignId: input.campaignId, payload: { visitId: input.visitId } });

    return this.service.tableOf(input.campaignId, scope.tx);
  }
}
