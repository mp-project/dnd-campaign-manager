import type { AppDatabase } from "#core/db/pool";
import type { ChangeSceneDto } from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { TableChange } from "#src/modules/game-table/service/GameTableService";
import { GameTableChangeUseCase } from "#src/modules/game-table/useCase/GameTableChangeUseCase";

type ChangeSceneInput = { campaignId: string; command: ChangeSceneDto };

/** The group goes on to another scene, or into free play. */
export class ChangeSceneUseCase extends GameTableChangeUseCase<ChangeSceneInput> {
  protected actionOf({ command }: ChangeSceneInput) {
    return command.sectionId ? ("SCENE" as const) : ("FREE_PLAY" as const);
  }

  protected change(tx: AppDatabase, change: TableChange, input: ChangeSceneInput) {
    return this.service.changeScene(tx, change, input.command);
  }
}
