import type { ActionScope } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import {
  type ResponseLocationPositionListDto,
  toLocationPositionListResponse,
} from "#src/modules/locations/domain/dto/ResponseLocationMapDto";
import type { SaveLocationPositionsDto } from "#src/modules/locations/domain/dto/SaveLocationPositionsDto";
import { LOCATION_ACTIONS } from "#src/modules/locations/history/TrackedLocation";
import { LocationMapMutation } from "#src/modules/locations/useCase/LocationMapMutation";

type SaveLocationPositionsInput = { campaignId: string; command: SaveLocationPositionsDto };

/** Answers the positions as saved; places put on the view for the first time are created. */
export class SaveLocationPositionsUseCase extends LocationMapMutation<
  SaveLocationPositionsInput,
  ResponseLocationPositionListDto
> {
  protected readonly action = LOCATION_ACTIONS.savePositions;

  protected async perform(scope: ActionScope, _context: RequestContext, input: SaveLocationPositionsInput) {
    return toLocationPositionListResponse(await this.map.savePositions(scope, input.campaignId, input.command));
  }
}
