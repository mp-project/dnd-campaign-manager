import type { ActionScope } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { LOCATION_ACTIONS } from "#src/modules/locations/history/TrackedLocation";
import { LocationMapMutation } from "#src/modules/locations/useCase/LocationMapMutation";

type DeleteLocationMarkerInput = { campaignId: string; locationId: string; markerId: string; expectedVersion: number };

/** Removes a marker; undoing it in the place's history brings it back with its number. */
export class DeleteLocationMarkerUseCase extends LocationMapMutation<DeleteLocationMarkerInput, void> {
  protected readonly action = LOCATION_ACTIONS.deleteMarker;

  protected async perform(scope: ActionScope, _context: RequestContext, input: DeleteLocationMarkerInput) {
    const place = await this.locations.requireCampaignLocation(scope.tx, input);

    await this.map.deleteMarker(scope, place, input.markerId, input.expectedVersion);
  }
}
