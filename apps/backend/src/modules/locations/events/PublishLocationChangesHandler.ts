import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { LOCATION_ENTITY_TYPE } from "#src/modules/locations/history/TrackedLocation";
import {
  LOCATION_MARKER_ENTITY_TYPE,
  LOCATION_POSITION_ENTITY_TYPE,
} from "#src/modules/locations/history/TrackedLocationMap";

/**
 * A place of a campaign changed (texts, where it lies, status …), or was moved on a map, or a
 * marker on its picture changed: every member reloads the places they read, so pins move live. The message names nothing, because what a player reads depends on shares; the API
 * decides on reload. Shares themselves send `content-shares`.
 */
@EventHandler(
  historyChangedEventName(LOCATION_ENTITY_TYPE),
  historyChangedEventName(LOCATION_POSITION_ENTITY_TYPE),
  historyChangedEventName(LOCATION_MARKER_ENTITY_TYPE),
  historyChangedEventName(ASSET_ENTITY_TYPE),
)
export class PublishLocationChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, kind } = event.payload;

    // Its asset rows, whichever action changed them (also undo, generic routes).
    if (!campaignId || (entityType === ASSET_ENTITY_TYPE && kind !== "LOCATION")) return;

    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "locations", campaignId });
  }
}
