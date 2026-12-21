import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { STORYLINE_ENTITY_TYPE } from "#src/modules/storylines/history/TrackedStoryline";
import { STORYLINE_SECTION_ENTITY_TYPE } from "#src/modules/storylines/history/TrackedStorylineSection";

/** Asset types whose name or status storylines show: their own, their scenes', and what scenes and conditions name. */
const NAMED_TYPES = new Set(["STORYLINE", "STORYLINE_SECTION", "LOCATION", "NPC", "ENCOUNTER", "QUEST", "FACTION", "ITEM"]);

/**
 * A storyline or scene changed, or content a scene names did: game masters and editors reload the
 * storylines (players never read them).
 */
@EventHandler(
  historyChangedEventName(STORYLINE_ENTITY_TYPE),
  historyChangedEventName(STORYLINE_SECTION_ENTITY_TYPE),
  historyChangedEventName(ASSET_ENTITY_TYPE),
)
export class PublishStorylineChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, kind } = event.payload;

    if (!campaignId) return;
    if (entityType === ASSET_ENTITY_TYPE && !NAMED_TYPES.has(kind ?? "")) return;

    this.realtime.invalidate({ kind: "campaignEditors", campaignId }, { resource: "storylines", campaignId });
  }
}
