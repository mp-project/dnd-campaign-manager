import { errorMessageKey, isApiError } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";

const REASONS = new Set(["workbenchExists", "labelTaken", "noOfficialContent", "rulesetInUse", "notOfferable", "rulesetArchived"]);

/** The reason of a 409, if it names one. */
export function reasonOf(error: unknown): string | undefined {
  const reason = isApiError(error) && error.status === 409 ? (error.details as { reason?: unknown } | undefined)?.reason : undefined;

  return typeof reason === "string" ? reason : undefined;
}

/** A 409 without a reason on creating a ruleset: another ruleset has the code. */
export function isCodeTaken(error: unknown): boolean {
  return isApiError(error) && error.status === 409 && reasonOf(error) === undefined;
}

/** What to tell when something on the official content fails: the reason of a 409, else the general text. */
export function useOfficialErrorText() {
  const { t } = useAppI18n();

  return (error: unknown): string => {
    const reason = reasonOf(error);

    if (reason === "rulesetInUse") {
      const details = (isApiError(error) ? error.details : {}) as { campaigns?: number; content?: number };
      return t("official.errors.rulesetInUse", { campaigns: details.campaigns ?? 0, content: details.content ?? 0 });
    }
    // i18n-dynamic: official.errors.*
    return reason && REASONS.has(reason) ? t(`official.errors.${reason}` as never) : t(errorMessageKey(error));
  };
}
