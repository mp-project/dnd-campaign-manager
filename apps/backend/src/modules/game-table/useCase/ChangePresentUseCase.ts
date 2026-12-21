import type { AppDatabase } from "#core/db/pool";
import type { ChangePresentDto } from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { TableChange } from "#src/modules/game-table/service/GameTableService";
import { GameTableChangeUseCase } from "#src/modules/game-table/useCase/GameTableChangeUseCase";

type ChangePresentInput = { campaignId: string; command: ChangePresentDto };

/** Who sits at the table changed during the session. */
export class ChangePresentUseCase extends GameTableChangeUseCase<ChangePresentInput> {
  protected actionOf() {
    return "PRESENT" as const;
  }

  protected change(tx: AppDatabase, change: TableChange, input: ChangePresentInput) {
    return this.service.changePresent(tx, change, input.command.presentUserIds);
  }
}
