import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { BACKGROUND_ENTITY_TYPE } from "#src/modules/backgrounds/history/TrackedBackground";

/**
 * A background of a campaign changed (definition, release, status …): every member reloads the
 * backgrounds they read. The message names nothing, because what a player sees depends on
 * releases; the API decides on reload. Global rule content has no campaign and sends nothing.
 */
@EventHandler(historyChangedEventName(BACKGROUND_ENTITY_TYPE), historyChangedEventName(ASSET_ENTITY_TYPE))
export class PublishBackgroundChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, action } = event.payload;

    // The asset of a background changes in the background's actions (`background.*`).
    if (!campaignId || (entityType === ASSET_ENTITY_TYPE && !action.startsWith("background."))) return;

    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "backgrounds", campaignId });
  }
}
