import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { PLAYLIST_ENTITY_TYPE, SOUND_ENTITY_TYPE } from "#src/modules/audio/history/TrackedAudio";

const ASSET_MEDIA_ENTITY_TYPE = "assetMedia";

/** Asset types whose name or status the audio pages show. */
const NAMED_TYPES = new Set(["PLAYLIST", "SOUND"]);

/**
 * A playlist or sound changed, or a track did (a `TRACK` media assignment): game masters and
 * editors reload the music. Players have none yet, so the message goes to editors only.
 */
@EventHandler(
  historyChangedEventName(PLAYLIST_ENTITY_TYPE),
  historyChangedEventName(SOUND_ENTITY_TYPE),
  historyChangedEventName(ASSET_ENTITY_TYPE),
  historyChangedEventName(ASSET_MEDIA_ENTITY_TYPE),
)
export class PublishAudioChangesHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    const { campaignId, entityType, kind } = event.payload;

    if (!campaignId) return;
    if (entityType === ASSET_ENTITY_TYPE && !NAMED_TYPES.has(kind ?? "")) return;
    if (entityType === ASSET_MEDIA_ENTITY_TYPE && kind !== "TRACK") return;

    this.realtime.invalidate({ kind: "campaignEditors", campaignId }, { resource: "audio", campaignId });
  }
}
