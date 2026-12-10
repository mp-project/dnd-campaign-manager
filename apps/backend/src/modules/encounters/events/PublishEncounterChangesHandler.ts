import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { ENCOUNTER_ENTITY_TYPE } from "#src/modules/encounters/history/TrackedEncounter";

/** Asset types whose name or status an encounter shows: its own, its place, persons, monsters, items and subjects. */
const NAMED_TYPES = new Set(["ENCOUNTER", "NPC", "FACTION", "LOCATION", "MONSTER", "ITEM"]);

/** A monster's row: its challenge rating and experience weigh in the difficulty. */
const MONSTER_ENTITY_TYPE = "monster";

/**
 * An encounter changed, or content it names did: every member reloads the encounters they read. The
 * message names nothing, because what a player reads depends on shares; the API decides on reload.
 * Shares themselves send `content-shares`, the campaign's group `campaign-settings`.
 */
@EventHandler(
  historyChangedEventName(ENCOUNTER_ENTITY_TYPE),
  historyChangedEventName(ASSET_ENTITY_TYPE),
  historyChangedEventName(MONSTER_ENTITY_TYPE),
)
export class PublishEncounterChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, kind } = event.payload;

    if (!campaignId) return;
    if (entityType === ASSET_ENTITY_TYPE && !NAMED_TYPES.has(kind ?? "")) return;

    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "encounters", campaignId });
  }
}
