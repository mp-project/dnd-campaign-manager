import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { ITEM_ENTITY_TYPE, ITEM_KNOWLEDGE_ENTITY_TYPE } from "#src/modules/items/history/TrackedItem";

/**
 * An item of a campaign changed (content, release, status): every member reloads the items they
 * read. The message names nothing, because what a player sees depends on releases; the API decides
 * on reload. Global rule content has no campaign and sends nothing. Instances come with characters;
 * what a player knows of one decides whether they read its item (identified), so it reloads too.
 */
@EventHandler(
  historyChangedEventName(ITEM_ENTITY_TYPE),
  historyChangedEventName(ASSET_ENTITY_TYPE),
  historyChangedEventName(ITEM_KNOWLEDGE_ENTITY_TYPE),
)
export class PublishItemChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, kind } = event.payload;

    // Its asset rows, whichever action changed them (also undo, generic routes).
    if (!campaignId || (entityType === ASSET_ENTITY_TYPE && kind !== "ITEM")) return;

    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "items", campaignId });
  }
}
