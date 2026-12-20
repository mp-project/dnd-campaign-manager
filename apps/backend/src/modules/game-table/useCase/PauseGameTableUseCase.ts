import type { AppDatabase } from "#core/db/pool";
import type { PauseGameTableDto } from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { TableChange } from "#src/modules/game-table/service/GameTableService";
import { GameTableChangeUseCase } from "#src/modules/game-table/useCase/GameTableChangeUseCase";

type PauseGameTableInput = { campaignId: string; command: PauseGameTableDto };

/** Pauses the running session or goes on with it; the clock leaves pauses out. */
export class PauseGameTableUseCase extends GameTableChangeUseCase<PauseGameTableInput> {
  protected actionOf({ command }: PauseGameTableInput) {
    return command.paused ? ("PAUSE" as const) : ("RESUME" as const);
  }

  protected change(tx: AppDatabase, change: TableChange, input: PauseGameTableInput) {
    return this.service.pause(tx, change, input.command.paused);
  }
}
