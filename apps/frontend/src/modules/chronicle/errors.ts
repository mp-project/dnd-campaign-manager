import { useErrorText } from "@/core/api/errorText";
import { isApiError } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";

/** The reasons the API names when it refuses a chronicle write (`details.reason` of a 409). */
const REASONS = new Set(["sessionMissing", "subjectMissing", "notMember", "recorded", "notThread"]);

/** What to tell after a chronicle write failed: its reason where the API names one, else the general text. */
export function useChronicleErrorText() {
  const { t } = useAppI18n();
  const general = useErrorText();
  return (error: unknown): string => {
    if (isApiError(error) && error.status === 409) {
      const reason = (error.details as { reason?: unknown } | undefined)?.reason;
      // i18n-dynamic: chronicle.errors.*
      if (typeof reason === "string" && REASONS.has(reason)) return t(`chronicle.errors.${reason}` as never);
    }
    return general(error);
  };
}
