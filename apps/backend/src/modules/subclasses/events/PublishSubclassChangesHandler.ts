import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { SUBCLASS_ENTITY_TYPE } from "#src/modules/subclasses/history/TrackedSubclass";

/**
 * A subclass of a campaign changed: members reload the classes they read, which show their
 * subclasses (resource `classes`, no ids, as for the classes themselves).
 */
@EventHandler(historyChangedEventName(SUBCLASS_ENTITY_TYPE), historyChangedEventName(ASSET_ENTITY_TYPE))
export class PublishSubclassChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, kind } = event.payload;

    if (!campaignId || (entityType === ASSET_ENTITY_TYPE && kind !== "SUBCLASS")) return;

    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "classes", campaignId });
  }
}
