import { errorMessageKey, isApiError } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";

/** Answers of the marketplace and its adoptions the general error texts don't tell well. */
const REASONS = new Set(["packageKind", "alreadyReported", "ownPackage", "importRunning"]);

/** What to tell when adopting or reporting a package fails: the reason of a 409, else the general text. */
export function useMarketplaceErrorText() {
  const { t } = useAppI18n();

  return (error: unknown): string => {
    const reason = isApiError(error) && error.status === 409 ? (error.details as { reason?: unknown } | undefined)?.reason : undefined;

    // i18n-dynamic: marketplace.errors.*
    return typeof reason === "string" && REASONS.has(reason) ? t(`marketplace.errors.${reason}` as never) : t(errorMessageKey(error));
  };
}
