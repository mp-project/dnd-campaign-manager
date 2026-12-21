import type { ResponseGameTableDto } from "#src/modules/game-table/domain/dto/ResponseGameTableDto";
import type { GameTableService } from "#src/modules/game-table/service/GameTableService";

/** The game table of a campaign; the route lets only game master and editors in. */
export class GetGameTableUseCase {
  constructor(private readonly service: GameTableService) {}

  execute(input: { campaignId: string }): Promise<ResponseGameTableDto> {
    return this.service.tableOf(input.campaignId);
  }
}
