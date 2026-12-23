import type { PublicService } from "#core/app/publicService";
import type { AppDatabase } from "#core/db/pool";
import { UnauthorizedError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import type { RealtimeBroker } from "#core/realtime/index";
import type { AssetsService } from "#src/modules/assets/index";
import type { ResponseGameTableDto } from "#src/modules/game-table/domain/dto/ResponseGameTableDto";
import type { ShowOnBoardDto } from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { GameTableService, TableChange } from "#src/modules/game-table/service/GameTableService";
import { GameTableChangeUseCase } from "#src/modules/game-table/useCase/GameTableChangeUseCase";

type ShowOnBoardInput = { campaignId: string; command: ShowOnBoardDto };

/** Shows something on the players' board for as long as it lies there; nothing is shared or released with it. */
export class ShowOnBoardUseCase extends GameTableChangeUseCase<ShowOnBoardInput> {
  constructor(
    service: GameTableService,
    realtime: RealtimeBroker,
    private readonly assets: PublicService<AssetsService>,
  ) {
    super(service, realtime);
  }

  override async execute(context: RequestContext, input: ShowOnBoardInput): Promise<ResponseGameTableDto> {
    await this.assets.assertCanWrite(context, "SHARE", input.campaignId, this.service.db);

    return super.execute(context, input);
  }

  protected actionOf() {
    return "BOARD" as const;
  }

  protected async change(tx: AppDatabase, change: TableChange, { command }: ShowOnBoardInput) {
    const { campaignId, now, actorId } = change;

    if (!actorId) throw new UnauthorizedError();

    const { sessionId } = await this.service.showOnBoard(tx, { campaignId, now, actorId }, command);

    return { sessionId };
  }
}
