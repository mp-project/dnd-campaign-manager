import { isApiError } from "@/core/api/errors";
import { useErrorText } from "@/core/api/errorText";
import { useAppI18n } from "@/core/i18n";

/** Reasons the export routes give (`details.reason`), each with its own text. */
const REASONS = ["exportRunning", "exportNotReady"] as const;
type Reason = (typeof REASONS)[number];

function exportReasonOf(error: unknown): Reason | null {
  if (!isApiError(error)) return null;
  const reason = (error.details as { reason?: unknown } | null)?.reason;
  return REASONS.find((known) => known === reason) ?? null;
}

/** Text of a refused export request: its reason where known, else the general error text. */
export function useExportErrorText() {
  const { t } = useAppI18n();
  const errorText = useErrorText();
  return (error: unknown): string => {
    const reason = exportReasonOf(error);
    // i18n-dynamic: import-export.errors.*
    return reason ? t(`import-export.errors.${reason}`) : errorText(error);
  };
}
