import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { CHARACTER_ENTITY_TYPE } from "#src/modules/characters/history/TrackedCharacter";

/** The items module's instance rows (`TrackedItemInstance`) and what players know of them. */
const ITEM_INSTANCE_ENTITY_TYPE = "itemInstance";
const ITEM_KNOWLEDGE_ENTITY_TYPE = "itemInstanceKnowledge";

/**
 * A character of a campaign changed (what it is built of, texts, its asset): every member reloads
 * the characters, since every member reads them (others' in the group view). The message names
 * nothing; the API decides on reload what each member gets.
 */
@EventHandler(
  historyChangedEventName(CHARACTER_ENTITY_TYPE),
  historyChangedEventName(ASSET_ENTITY_TYPE),
  // Items characters hold (given, equipped, used up …); also changes through the items' own routes.
  historyChangedEventName(ITEM_INSTANCE_ENTITY_TYPE),
  // An item identified for a player (or no longer): the sheet names it, its features and spells.
  historyChangedEventName(ITEM_KNOWLEDGE_ENTITY_TYPE),
)
export class PublishCharacterChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, kind } = event.payload;

    if (!campaignId) return;
    // Its asset rows, whichever action changed them (also undo, generic routes).
    if (entityType === ASSET_ENTITY_TYPE && kind !== "PLAYER_CHARACTER") return;

    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "characters", campaignId });
  }
}
