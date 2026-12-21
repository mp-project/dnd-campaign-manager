import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { CAMPAIGN_FLAG_ENTITY_TYPE } from "#src/modules/campaign-state/history/TrackedCampaignFlag";

/** A story flag was created, changed (set, unset) or deleted: GMs and editors reload the state (players never read it). */
@EventHandler(historyChangedEventName(CAMPAIGN_FLAG_ENTITY_TYPE))
export class PublishCampaignStateChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId } = event.payload;

    if (!campaignId) return;

    this.realtime.invalidate({ kind: "campaignEditors", campaignId }, { resource: "campaign-state", campaignId });
  }
}
