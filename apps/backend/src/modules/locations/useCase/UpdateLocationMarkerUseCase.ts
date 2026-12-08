import type { ActionScope } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import {
  type ResponseLocationMarkerDto,
  toLocationMarkerFullResponse,
} from "#src/modules/locations/domain/dto/ResponseLocationMapDto";
import type { UpdateLocationMarkerDto } from "#src/modules/locations/domain/dto/UpdateLocationMarkerDto";
import { LOCATION_ACTIONS } from "#src/modules/locations/history/TrackedLocation";
import { LocationMapMutation } from "#src/modules/locations/useCase/LocationMapMutation";

type UpdateLocationMarkerInput = {
  campaignId: string;
  locationId: string;
  markerId: string;
  command: UpdateLocationMarkerDto;
};

export class UpdateLocationMarkerUseCase extends LocationMapMutation<
  UpdateLocationMarkerInput,
  ResponseLocationMarkerDto
> {
  protected readonly action = LOCATION_ACTIONS.updateMarker;

  /** Content it names now must be one the writer reads (before the transaction). */
  protected override async prepare(context: RequestContext, input: UpdateLocationMarkerInput): Promise<void> {
    await this.map.assertTargetReadable(await this.assets.access(context, input.campaignId), input.command.targetAssetId);
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: UpdateLocationMarkerInput) {
    const place = await this.locations.requireCampaignLocation(scope.tx, input);

    return toLocationMarkerFullResponse(await this.map.updateMarker(scope, place, input.markerId, input.command));
  }
}
