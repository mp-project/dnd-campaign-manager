import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { ACTION_EVENTS } from "#core/log/catalog/index";
import { actionNames } from "#core/log/events/index";
import type { ResponseGameTableDto } from "#src/modules/game-table/domain/dto/ResponseGameTableDto";
import type { StartGameTableDto } from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { GameTableService } from "#src/modules/game-table/service/GameTableService";
import type { SessionsModuleDependencies } from "#src/modules/sessions/index";

type StartInput = { campaignId: string; command: StartGameTableDto };

/** Starts a planned session at the table; its participants are told, so the history doesn't undo it. */
export class StartGameTableUseCase extends MutationUseCase<StartInput, ResponseGameTableDto> {
  protected readonly action = actionNames(ACTION_EVENTS.session).start;
  protected override readonly revertible = false;

  constructor(
    history: HistoryPort,
    private readonly service: GameTableService,
    private readonly sessions: SessionsModuleDependencies["service"],
  ) {
    super(history);
  }

  protected async authorize(): Promise<Authorization> {
    return authorized();
  }

  protected async perform(scope: ActionScope, context: RequestContext, { campaignId, command }: StartInput) {
    const now = new Date();
    const { session } = await this.sessions.start(scope, { campaignId, sessionId: command.sessionId }, command.expectedVersion, now);

    await this.service.open(scope.tx, { campaignId, actorId: context.actorId ?? null, now }, session, command.presentUserIds);

    return this.service.tableOf(campaignId, scope.tx);
  }
}
