import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { QUEST_ENTITY_TYPE } from "#src/modules/quests/history/TrackedQuest";

/** Asset types whose name or status a quest shows: its own, its giver, place and items. */
const NAMED_TYPES = new Set(["QUEST", "NPC", "FACTION", "LOCATION", "ITEM"]);

/**
 * A quest changed, or content it names did: every member reloads the quests they read. The message
 * names nothing, because what a player reads depends on shares; the API decides on reload. Shares
 * themselves send `content-shares`.
 */
@EventHandler(historyChangedEventName(QUEST_ENTITY_TYPE), historyChangedEventName(ASSET_ENTITY_TYPE))
export class PublishQuestChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, kind } = event.payload;

    if (!campaignId) return;
    if (entityType === ASSET_ENTITY_TYPE && !NAMED_TYPES.has(kind ?? "")) return;

    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "quests", campaignId });
  }
}
