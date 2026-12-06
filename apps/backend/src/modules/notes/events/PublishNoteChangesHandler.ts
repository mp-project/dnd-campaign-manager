import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { NOTE_ENTITY_TYPE } from "#src/modules/notes/history/TrackedNote";

/**
 * A note changed (text, visibility, name, status …): every member reloads the notes they read. The
 * message names no note, because who may read one differs per member; the API decides on reload.
 */
@EventHandler(historyChangedEventName(NOTE_ENTITY_TYPE), historyChangedEventName(ASSET_ENTITY_TYPE))
export class PublishNoteChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, kind } = event.payload;

    // Its asset rows, whichever action changed them (also undo, generic routes).
    if (!campaignId || (entityType === ASSET_ENTITY_TYPE && kind !== "NOTE")) return;

    this.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "notes", campaignId });
  }
}
