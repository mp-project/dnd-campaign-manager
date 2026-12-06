import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { CLASS_ENTITY_TYPE } from "#src/modules/classes/history/TrackedClass";

/**
 * A class of a campaign changed (definition, release, status …): every member reloads the classes
 * they read. The message names nothing, because what a player sees depends on releases; the API
 * decides on reload. Global rule content has no campaign and sends nothing.
 */
@EventHandler(historyChangedEventName(CLASS_ENTITY_TYPE), historyChangedEventName(ASSET_ENTITY_TYPE))
export class PublishClassChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, kind } = event.payload;

    // The asset rows of classes, whichever action changed them (also undo, generic routes).
    if (!campaignId || (entityType === ASSET_ENTITY_TYPE && kind !== "CLASS")) return;

    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "classes", campaignId });
  }
}
