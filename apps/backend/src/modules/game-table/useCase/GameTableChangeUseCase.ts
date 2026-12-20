import type { AppDatabase } from "#core/db/pool";
import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import type { RealtimeBroker } from "#core/realtime/index";
import type { ResponseGameTableDto } from "#src/modules/game-table/domain/dto/ResponseGameTableDto";
import type { GameTableService, TableChange } from "#src/modules/game-table/service/GameTableService";

type TableInput = { campaignId: string };
type TableAction = "PAUSE" | "RESUME" | "PRESENT" | "SCENE" | "FREE_PLAY" | "SCENE_BACK" | "OUTCOME" | "STEP" | "WHEREABOUTS";

/**
 * Base of every change at the table: one transaction, then the line in the log, the hint to the
 * other devices of game master and editors, and the whole table as the answer. The route lets only
 * them in; live state has no history.
 */
export abstract class GameTableChangeUseCase<Input extends TableInput> {
  constructor(
    protected readonly service: GameTableService,
    private readonly realtime: RealtimeBroker,
  ) {}

  protected abstract actionOf(input: Input): TableAction;

  /** Makes the change; answers the running session it belongs to, if it needs one. */
  protected abstract change(
    tx: AppDatabase,
    change: TableChange,
    input: Input,
  ): Promise<{ sessionId: string } | void>;

  async execute(context: RequestContext, input: Input): Promise<ResponseGameTableDto> {
    const { campaignId } = input;
    const result = await this.service.transactionManager.inTransaction((tx) =>
      this.change(tx, { campaignId, actorId: context.actorId ?? null, now: new Date() }, input),
    );

    logEvent(LOG_EVENTS.gameTable.changed, { id: result?.sessionId ?? null, action: this.actionOf(input) }, { campaignId });
    this.realtime.invalidate({ kind: "campaignEditors", campaignId }, { resource: "game-table", campaignId });

    return this.service.tableOf(campaignId);
  }
}
