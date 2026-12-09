import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { FACTION_ENTITY_TYPE } from "#src/modules/factions/history/TrackedFaction";
import { FACTION_RELATIONSHIP, MEMBER_OF } from "#src/modules/factions/service/factionRelations";

const ASSET_LINK_ENTITY_TYPE = "assetLink";

/** Asset types whose name or status a faction shows: its own, its members and its seat. */
const NAMED_TYPES = new Set(["FACTION", "NPC", "LOCATION"]);
const RELATIONS = new Set([MEMBER_OF.type, FACTION_RELATIONSHIP.type]);

/**
 * A faction changed, a membership or a relationship between factions did, or a person or place it
 * names: every member reloads the factions they read. The message names nothing, because what a
 * player reads depends on shares; the API decides on reload. Shares themselves send `content-shares`.
 */
@EventHandler(
  historyChangedEventName(FACTION_ENTITY_TYPE),
  historyChangedEventName(ASSET_ENTITY_TYPE),
  historyChangedEventName(ASSET_LINK_ENTITY_TYPE),
)
export class PublishFactionChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, kind } = event.payload;

    if (!campaignId) return;
    if (entityType === ASSET_ENTITY_TYPE && !NAMED_TYPES.has(kind ?? "")) return;
    if (entityType === ASSET_LINK_ENTITY_TYPE && !RELATIONS.has(kind ?? "")) return;

    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "factions", campaignId });
  }
}
