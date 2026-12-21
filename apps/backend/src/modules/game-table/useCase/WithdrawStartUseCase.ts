import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { ACTION_EVENTS } from "#core/log/catalog/index";
import { actionNames } from "#core/log/events/index";
import { ConflictError } from "#core/error/http/index";
import type { ResponseGameTableDto } from "#src/modules/game-table/domain/dto/ResponseGameTableDto";
import type { GameTableService } from "#src/modules/game-table/service/GameTableService";
import type { SessionsModuleDependencies } from "#src/modules/sessions/index";

/** Takes back the start of the running session (started by mistake); it is planned again. */
export class WithdrawStartUseCase extends MutationUseCase<{ campaignId: string }, ResponseGameTableDto> {
  protected readonly action = actionNames(ACTION_EVENTS.session).withdrawStart;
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

  protected async perform(scope: ActionScope, _context: RequestContext, { campaignId }: { campaignId: string }) {
    const running = await this.sessions.running(campaignId, scope.tx);

    if (!running) throw new ConflictError("No session of the campaign runs", { reason: "notRunning" });

    await this.sessions.withdrawStart(scope, { campaignId, sessionId: running.session.id });
    await this.service.discardRun(scope.tx, campaignId, running.session.id);

    return this.service.tableOf(campaignId, scope.tx);
  }
}
