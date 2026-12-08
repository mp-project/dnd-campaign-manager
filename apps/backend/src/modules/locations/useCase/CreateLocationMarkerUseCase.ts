import type { ActionScope } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { CreateLocationMarkerDto } from "#src/modules/locations/domain/dto/CreateLocationMarkerDto";
import {
  type ResponseLocationMarkerDto,
  toLocationMarkerFullResponse,
} from "#src/modules/locations/domain/dto/ResponseLocationMapDto";
import { LOCATION_ACTIONS } from "#src/modules/locations/history/TrackedLocation";
import { LocationMapMutation } from "#src/modules/locations/useCase/LocationMapMutation";

type CreateLocationMarkerInput = { campaignId: string; locationId: string; command: CreateLocationMarkerDto };

export class CreateLocationMarkerUseCase extends LocationMapMutation<
  CreateLocationMarkerInput,
  ResponseLocationMarkerDto
> {
  protected readonly action = LOCATION_ACTIONS.createMarker;

  /** The content it names must be one the writer reads (before the transaction). */
  protected override async prepare(context: RequestContext, input: CreateLocationMarkerInput): Promise<void> {
    await this.map.assertTargetReadable(await this.assets.access(context, input.campaignId), input.command.targetAssetId);
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: CreateLocationMarkerInput) {
    const place = await this.locations.requireCampaignLocation(scope.tx, input);

    return toLocationMarkerFullResponse(await this.map.createMarker(scope, place, input.command));
  }
}
