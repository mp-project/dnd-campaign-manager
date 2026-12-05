import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { FEAT_ENTITY_TYPE } from "#src/modules/feats/history/TrackedFeat";

/**
 * A feat of a campaign changed (definition, release, status …): every member reloads the feats
 * they read. The message names nothing, because what a player sees depends on releases; the API
 * decides on reload. Global rule content has no campaign and sends nothing.
 */
@EventHandler(historyChangedEventName(FEAT_ENTITY_TYPE), historyChangedEventName(ASSET_ENTITY_TYPE))
export class PublishFeatChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, action } = event.payload;

    // The asset of a feat changes in the feat's actions (`feat.*`).
    if (!campaignId || (entityType === ASSET_ENTITY_TYPE && !action.startsWith("feat."))) return;

    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "feats", campaignId });
  }
}
