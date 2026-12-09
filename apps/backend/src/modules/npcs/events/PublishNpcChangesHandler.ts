import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ACTOR_ENTITY_TYPE } from "#src/modules/actors/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { NPC_ENTITY_TYPE } from "#src/modules/npcs/history/TrackedNpc";
import { NPC_RELATIONSHIP } from "#src/modules/npcs/service/npcRelationship";

const ASSET_LINK_ENTITY_TYPE = "assetLink";

/**
 * A person of a campaign changed (texts, attitude, status …) or a relationship between persons did:
 * every member reloads the persons they read. The message names nothing, because what a player
 * reads depends on shares; the API decides on reload. Shares themselves send `content-shares`. A
 * stat block (of a person or a monster: the event doesn't tell) reaches only GMs and editors, since
 * players never read a person's stat block.
 */
@EventHandler(
  historyChangedEventName(NPC_ENTITY_TYPE),
  historyChangedEventName(ASSET_ENTITY_TYPE),
  historyChangedEventName(ASSET_LINK_ENTITY_TYPE),
  historyChangedEventName(ACTOR_ENTITY_TYPE),
)
export class PublishNpcChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, kind } = event.payload;

    if (!campaignId) return;
    if (entityType === ACTOR_ENTITY_TYPE) {
      this.realtime.invalidate({ kind: "campaignEditors", campaignId }, { resource: "npcs", campaignId });
      return;
    }
    // Its asset rows, whichever action changed them (also undo, generic routes), and its relationships.
    if (entityType === ASSET_ENTITY_TYPE && kind !== "NPC") return;
    if (entityType === ASSET_LINK_ENTITY_TYPE && kind !== NPC_RELATIONSHIP.type) return;

    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "npcs", campaignId });
  }
}
