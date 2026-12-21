import type { AppDatabase } from "#core/db/pool";
import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import type { RealtimeBroker } from "#core/realtime/index";
import type { ResponseGameTableDto } from "#src/modules/game-table/domain/dto/ResponseGameTableDto";
import type { GameTableService, TableChange } from "#src/modules/game-table/service/GameTableService";

type TableInput = { campaignId: string };
type TableAction = "PAUSE" | "RESUME" | "PRESENT" | "SCENE" | "FREE_PLAY" | "SCENE_BACK" | "OUTCOME" | "STEP" | "WHEREABOUTS" | "BOARD";

/** What the players' board shows too. */
const ON_THE_BOARD: ReadonlySet<TableAction> = new Set(["PAUSE", "RESUME", "BOARD"]);

/**
 * Base of every change at the table: one transaction, then the line in the log, the hint to the
 * other devices of game master and editors (and to the players' board where it shows), and the whole table as the answer. The route lets only
 * them in; live state has no history.
 */
export abstract class GameTableChangeUseCase<Input extends TableInput> {
  constructor(
    protected readonly service: GameTableService,
    private readonly realtime: RealtimeBroker,
  ) {}

  protected abstract actionOf(input: Input): TableAction;

  /** Makes the change; answers the running session it belongs to, if it needs one, and what is left to do after the commit. */
  protected abstract change(
    tx: AppDatabase,
    change: TableChange,
    input: Input,
  ): Promise<{ sessionId: string; afterCommit?: () => Promise<void> } | void>;

  async execute(context: RequestContext, input: Input): Promise<ResponseGameTableDto> {
    const { campaignId } = input;
    const result = await this.service.transactionManager.inTransaction((tx) =>
      this.change(tx, { campaignId, actorId: context.actorId ?? null, now: new Date() }, input),
    );

    await result?.afterCommit?.();

    const action = this.actionOf(input);

    logEvent(LOG_EVENTS.gameTable.changed, { id: result?.sessionId ?? null, action }, { campaignId });
    this.realtime.invalidate({ kind: "campaignEditors", campaignId }, { resource: "game-table", campaignId });
    if (ON_THE_BOARD.has(action)) this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "board", campaignId });

    return this.service.tableOf(campaignId);
  }
}
