import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { FEATURE_ENTITY_TYPE } from "#src/modules/features/history/TrackedFeature";

/**
 * A feature of a campaign changed (definition, text, release, status …): every member reloads the
 * features they read (views, peeks, pinned windows) and what grants them (sheets). The message
 * names nothing, because what a player sees depends on releases and on what reveals a feature.
 * Global rule content has no campaign and sends nothing.
 */
@EventHandler(historyChangedEventName(FEATURE_ENTITY_TYPE), historyChangedEventName(ASSET_ENTITY_TYPE))
export class PublishFeatureChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, kind } = event.payload;

    // Its asset rows, whichever action changed them (also undo).
    if (!campaignId || (entityType === ASSET_ENTITY_TYPE && kind !== "FEATURE")) return;

    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "features", campaignId });
  }
}
