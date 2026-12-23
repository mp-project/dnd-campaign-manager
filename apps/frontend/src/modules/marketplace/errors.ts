import { errorMessageKey, isApiError } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";

function reasonOf(error: unknown): string | undefined {
  const reason = isApiError(error) && error.status === 409 ? (error.details as { reason?: unknown } | undefined)?.reason : undefined;

  return typeof reason === "string" ? reason : undefined;
}

function useReasonText(reasons: ReadonlySet<string>) {
  const { t } = useAppI18n();

  return (error: unknown): string => {
    const reason = reasonOf(error);

    // i18n-dynamic: marketplace.errors.*
    return reason && reasons.has(reason) ? t(`marketplace.errors.${reason}` as never) : t(errorMessageKey(error));
  };
}

/** What to tell when adopting or reporting a package fails: the reason of a 409, else the general text. */
export function useMarketplaceErrorText() {
  return useReasonText(new Set(["packageKind", "alreadyReported", "ownPackage", "importRunning", "rulesetMismatch", "contentUnavailable"]));
}

/** What to tell when submitting a package or withdrawing one fails. */
export function usePublishErrorText() {
  return useReasonText(new Set(["packageLimit", "kindChanged", "versionPending", "labelTaken", "contentUnavailable", "coverUnavailable", "licenseRequired", "rightsUnconfirmed"]));
}
