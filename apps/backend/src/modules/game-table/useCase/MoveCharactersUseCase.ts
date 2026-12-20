import type { AppDatabase } from "#core/db/pool";
import type { MoveCharactersDto } from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { TableChange } from "#src/modules/game-table/service/GameTableService";
import { GameTableChangeUseCase } from "#src/modules/game-table/useCase/GameTableChangeUseCase";

type MoveCharactersInput = { campaignId: string; command: MoveCharactersDto };

/** Characters arrive at a place. */
export class MoveCharactersUseCase extends GameTableChangeUseCase<MoveCharactersInput> {
  protected actionOf() {
    return "WHEREABOUTS" as const;
  }

  protected change(tx: AppDatabase, change: TableChange, input: MoveCharactersInput) {
    return this.service.moveCharacters(tx, change, input.command);
  }
}
