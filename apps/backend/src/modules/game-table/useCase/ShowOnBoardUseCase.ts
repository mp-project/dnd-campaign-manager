import type { PublicService } from "#core/app/publicService";
import type { AppDatabase } from "#core/db/pool";
import { UnauthorizedError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import type { RealtimeBroker } from "#core/realtime/index";
import type { AssetsService } from "#src/modules/assets/index";
import type { ContentSharesModuleDependencies } from "#src/modules/content-shares/index";
import type { ResponseGameTableDto } from "#src/modules/game-table/domain/dto/ResponseGameTableDto";
import type { ShowOnBoardDto } from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { GameTableService, TableChange } from "#src/modules/game-table/service/GameTableService";
import { GameTableChangeUseCase } from "#src/modules/game-table/useCase/GameTableChangeUseCase";

type ShowOnBoardInput = { campaignId: string; command: ShowOnBoardDto };

/** Shows something on the players' board; content is revealed to them like a share made by hand. */
export class ShowOnBoardUseCase extends GameTableChangeUseCase<ShowOnBoardInput> {
  constructor(
    service: GameTableService,
    realtime: RealtimeBroker,
    private readonly assets: PublicService<AssetsService>,
    private readonly shares: ContentSharesModuleDependencies["service"],
  ) {
    super(service, realtime);
  }

  override async execute(context: RequestContext, input: ShowOnBoardInput): Promise<ResponseGameTableDto> {
    await this.assets.assertCanWrite(context, "SHARE", input.campaignId, this.service.db);
    await this.shares.deleteExpired(input.campaignId);

    return super.execute(context, input);
  }

  protected actionOf() {
    return "BOARD" as const;
  }

  protected async change(tx: AppDatabase, change: TableChange, { command }: ShowOnBoardInput) {
    const { campaignId, now, actorId } = change;

    if (!actorId) throw new UnauthorizedError();

    const { sessionId, reveal } = await this.service.showOnBoard(tx, { campaignId, now, actorId }, command);

    return {
      sessionId,
      afterCommit: async () => {
        if (reveal) await this.shares.publishChange(reveal.change, { campaignId, actorId, shareId: reveal.shareId });
      },
    };
  }
}
