import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ACTOR_ENTITY_TYPE } from "#src/modules/actors/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { MONSTER_ENTITY_TYPE } from "#src/modules/monsters/history/TrackedMonster";

/** Asset types whose name or status a monster shows: its own and the items of its loot. */
const NAMED_TYPES = new Set(["MONSTER", "ITEM"]);

/**
 * A monster changed, its stat block did, or an item of its loot: every member reloads the monsters
 * they read. The message names nothing, because what a player reads depends on shares; the API
 * decides on reload. Shares themselves send `content-shares`.
 */
@EventHandler(
  historyChangedEventName(MONSTER_ENTITY_TYPE),
  historyChangedEventName(ACTOR_ENTITY_TYPE),
  historyChangedEventName(ASSET_ENTITY_TYPE),
)
export class PublishMonsterChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, kind } = event.payload;

    if (!campaignId) return;
    if (entityType === ASSET_ENTITY_TYPE && !NAMED_TYPES.has(kind ?? "")) return;

    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "monsters", campaignId });
  }
}
