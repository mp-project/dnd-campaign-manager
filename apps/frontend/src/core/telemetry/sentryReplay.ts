/** Session Replay in its own chunk: only visitors who allowed statistics download it. */
import { addEventProcessor, addIntegration, replayIntegration } from "@sentry/vue";

import { scrubAddress, scrubDeep } from "@/core/telemetry/addressPrivacy";

export function addReplay() {
  // Text and inputs masked, images and media blocked: the replay shows the layout, not the content.
  // Addresses lose query, fragment and slug like everywhere else: in the recording (page address,
  // links, navigation spans) and in the replay event's list of pages, which `beforeSend` never sees.
  const replay = replayIntegration({
    maskAllText: true,
    maskAllInputs: true,
    blockAllMedia: true,
    beforeAddRecordingEvent: (event) => scrubDeep(event),
  });
  addEventProcessor((event) => {
    if (event.type !== "replay_event") return event;
    const replayEvent = event as typeof event & { urls?: unknown[] };
    if (Array.isArray(replayEvent.urls)) {
      replayEvent.urls = replayEvent.urls.map((url) => (typeof url === "string" ? scrubAddress(url) : url));
    }
    if (replayEvent.request?.url) replayEvent.request = { url: scrubAddress(replayEvent.request.url) };
    return replayEvent;
  });
  addIntegration(replay);
  return replay;
}
