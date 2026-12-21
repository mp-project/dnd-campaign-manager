import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";

const ASSET_MEDIA_ENTITY_TYPE = "assetMedia";

/**
 * A picture or file was attached to content, changed or taken off (also through undo): every member
 * reloads the campaign's media (covers, maps, links). The message names nothing, since a player may
 * not know the content; the API decides what each one gets.
 */
@EventHandler(historyChangedEventName(ASSET_MEDIA_ENTITY_TYPE))
export class PublishMediaChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId } = event.payload;

    if (!campaignId) return;
    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "media", campaignId });
  }
}
