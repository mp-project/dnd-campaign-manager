import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { SESSION_ENTITY_TYPE } from "#src/modules/sessions/history/TrackedSession";

/** Asset types whose name or status a session shows: its own, its start scene and prepared content. */
const NAMED_TYPES = new Set(["SESSION", "STORYLINE_SECTION"]);

/**
 * A session changed, or its asset did: every member reloads the sessions they read. The message
 * names nothing, because what a player reads depends on being invited; the API decides on reload.
 * Answers send the same message from their own route.
 */
@EventHandler(historyChangedEventName(SESSION_ENTITY_TYPE), historyChangedEventName(ASSET_ENTITY_TYPE))
export class PublishSessionChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, kind } = event.payload;

    if (!campaignId) return;
    if (entityType === ASSET_ENTITY_TYPE && !NAMED_TYPES.has(kind ?? "")) return;

    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "sessions", campaignId });
  }
}
