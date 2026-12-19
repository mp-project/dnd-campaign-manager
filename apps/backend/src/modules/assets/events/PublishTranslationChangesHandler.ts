import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ASSET_TRANSLATION_ENTITY_TYPE } from "#src/modules/assets/history/TrackedAssetTranslation";

/**
 * Content was translated, or its translation changed or went (also through undo): every member
 * reloads what they read of the campaign, since its name shows wherever other content names it.
 * The message names nothing; the API decides what each one gets.
 */
@EventHandler(historyChangedEventName(ASSET_TRANSLATION_ENTITY_TYPE))
export class PublishTranslationChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId } = event.payload;

    if (!campaignId) return;
    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "content-translations", campaignId });
  }
}
