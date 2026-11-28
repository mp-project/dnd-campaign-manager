import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { CAMPAIGN_SETTINGS_ENTITY_TYPE } from "#src/modules/campaign-settings/history/TrackedCampaignSettings";

/**
 * The game master changed the campaign's settings: every member reloads them, because every
 * section stored so far (table rules) is meant for all members.
 */
@EventHandler(historyChangedEventName(CAMPAIGN_SETTINGS_ENTITY_TYPE))
export class PublishSettingsChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    if (!event.campaignId) return;

    this.realtime.invalidate(
      { kind: "campaignMembers", campaignId: event.campaignId },
      { resource: "campaign-settings", campaignId: event.campaignId },
    );
  }
}
