import { errorMessageKey, isApiError } from "@/core/api/errors";
import type { MessageKey } from "@/core/i18n/keys";

import type { TrackFailure } from "./tracks";

/** What went wrong with a file: a file that isn't audio is named as such, else the API's code. */
export function failureKeyOf(failure: TrackFailure): MessageKey {
  const reason = isApiError(failure.error) ? (failure.error.details as { reason?: unknown } | null | undefined)?.reason : undefined;
  return reason === "notAudio" ? "audio.tracks.notAudio" : errorMessageKey(failure.error);
}
