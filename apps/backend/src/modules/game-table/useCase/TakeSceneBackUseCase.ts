import type { AppDatabase } from "#core/db/pool";
import type { TakeSceneBackDto } from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { TableChange } from "#src/modules/game-table/service/GameTableService";
import { GameTableChangeUseCase } from "#src/modules/game-table/useCase/GameTableChangeUseCase";

type TakeSceneBackInput = { campaignId: string; command: TakeSceneBackDto };

/** Takes the last change of scene back. */
export class TakeSceneBackUseCase extends GameTableChangeUseCase<TakeSceneBackInput> {
  protected actionOf() {
    return "SCENE_BACK" as const;
  }

  protected change(tx: AppDatabase, change: TableChange, input: TakeSceneBackInput) {
    return this.service.takeSceneBack(tx, change, input.command);
  }
}
