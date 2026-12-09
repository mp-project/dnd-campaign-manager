import { isApiError } from "@/core/api/errors";
import { useErrorText } from "@/core/api/errorText";
import { useAppI18n } from "@/core/i18n";

/** Reasons the reputation routes give (`details.reason`), each with its own text. */
const REASONS = [
  "reputationDisabled",
  "accountExists",
  "subjectMissing",
  "subjectType",
  "subjectArchived",
  "subjectLevel",
  "atLimit",
  "alreadyReversed",
  "isReversal",
] as const;
type Reason = (typeof REASONS)[number];

/** The reason a reputation route refused, if it named one this module knows. */
export function reputationReasonOf(error: unknown): Reason | null {
  if (!isApiError(error)) return null;
  const reason = (error.details as { reason?: unknown } | null)?.reason;
  return REASONS.find((known) => known === reason) ?? null;
}

/** Whether the campaign keeps no reputation (the routes answer 404 then). */
export function isReputationDisabled(error: unknown): boolean {
  return reputationReasonOf(error) === "reputationDisabled";
}

/** Text of a refused reputation request: its reason where known, else the general error text. */
export function useReputationErrorText() {
  const { t } = useAppI18n();
  const errorText = useErrorText();
  return (error: unknown): string => {
    const reason = reputationReasonOf(error);
    // i18n-dynamic: reputation.errors.*
    return reason ? t(`reputation.errors.${reason}`) : errorText(error);
  };
}
