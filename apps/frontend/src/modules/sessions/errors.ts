import { useErrorText } from "@/core/api/errorText";
import { isApiError } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";

/**
 * The reasons the API names for a session action it refuses (`details.reason` of a 409 or 403):
 * the session's state changed meanwhile (started, called off, played, invited), nobody to invite or
 * remind, or the actor isn't a participant.
 */
const REASONS = new Set([
  "noParticipants",
  "started",
  "notStarted",
  "noneOpen",
  "played",
  "notPlayed",
  "notParticipant",
  "notInvited",
  "notDraft",
  "cancelled",
  "notMember",
  "running",
]);

/** What to tell after a session action failed: its reason where the API names one, else the general text. */
export function useSessionErrorText() {
  const { t } = useAppI18n();
  const general = useErrorText();
  return (error: unknown): string => {
    if (isApiError(error) && (error.status === 409 || error.status === 403)) {
      const reason = (error.details as { reason?: unknown } | undefined)?.reason;
      // i18n-dynamic: sessions.errors.*
      if (typeof reason === "string" && REASONS.has(reason)) return t(`sessions.errors.${reason}` as never);
    }
    return general(error);
  };
}
