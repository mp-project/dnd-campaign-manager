import { useErrorText } from "@/core/api/errorText";
import { isApiError } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";

/** The reasons the API names when the table refuses a change (`details.reason` of a 409). */
const REASONS = new Set([
  "notRunning",
  "sceneChanged",
  "sameScene",
  "sceneArchived",
  "nothingToTakeBack",
  "outcomeMissing",
  "stepMissing",
  "placeArchived",
  "notMember",
  "running",
  "otherRunning",
  "played",
  "cancelled",
  "effectApplied",
  "effectOutcome",
  "characterMissing",
  "reputationDisabled",
  "atLimit",
  "notActive",
]);

/** What to tell after a change at the table failed: its reason where the API names one, else the general text. */
export function useGameTableErrorText() {
  const { t } = useAppI18n();
  const general = useErrorText();
  return (error: unknown): string => {
    if (isApiError(error) && error.status === 409) {
      const reason = (error.details as { reason?: unknown } | undefined)?.reason;
      // i18n-dynamic: game-table.errors.*
      if (typeof reason === "string" && REASONS.has(reason)) return t(`game-table.errors.${reason}` as never);
    }
    return general(error);
  };
}
