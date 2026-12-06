import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { SPELL_ENTITY_TYPE, SPELL_LIST_ENTITY_TYPE } from "#src/modules/spells/history/TrackedSpell";

/**
 * A spell or spell list of a campaign changed (content, release, status, entries): every member
 * reloads the spells they read. The message names nothing, because what a player sees depends on
 * releases; the API decides on reload. Global rule content has no campaign and sends nothing.
 */
@EventHandler(
  historyChangedEventName(SPELL_ENTITY_TYPE),
  historyChangedEventName(SPELL_LIST_ENTITY_TYPE),
  historyChangedEventName(ASSET_ENTITY_TYPE),
)
export class PublishSpellChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, kind } = event.payload;

    // Its asset rows, whichever action changed them (also undo, generic routes).
    if (!campaignId || (entityType === ASSET_ENTITY_TYPE && kind !== "SPELL" && kind !== "SPELL_LIST")) return;

    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "spells", campaignId });
  }
}
