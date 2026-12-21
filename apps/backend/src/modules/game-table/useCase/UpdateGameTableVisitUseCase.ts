import type { AppDatabase } from "#core/db/pool";
import type { UpdateGameTableVisitDto } from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type { TableChange } from "#src/modules/game-table/service/GameTableService";
import { GameTableChangeUseCase } from "#src/modules/game-table/useCase/GameTableChangeUseCase";

type UpdateGameTableVisitInput = { campaignId: string; visitId: string; command: UpdateGameTableVisitDto };

/** Notes the outcome of a scene played or ticks one of its steps. */
export class UpdateGameTableVisitUseCase extends GameTableChangeUseCase<UpdateGameTableVisitInput> {
  protected actionOf({ command }: UpdateGameTableVisitInput) {
    return command.outcomeKey !== undefined ? ("OUTCOME" as const) : ("STEP" as const);
  }

  protected change(tx: AppDatabase, change: TableChange, input: UpdateGameTableVisitInput) {
    return this.service.updateVisit(tx, change, input.visitId, input.command);
  }
}
