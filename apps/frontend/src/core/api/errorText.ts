import { useAppI18n } from "@/core/i18n";

import { blockingUsagesOf, errorMessageKey } from "./errors";

/**
 * The text for a failed action, where the API says more than its code: content still in use names
 * what uses it ("Wird noch verwendet von: Magier, Feuermagier"); everything else is
 * `errorMessageKey`'s text.
 */
export function useErrorText() {
  const { t } = useAppI18n();
  return (error: unknown): string => {
    const blocking = blockingUsagesOf(error);
    return blocking.length ? t("errors.reasons.inUse", { names: blocking.join(", ") }) : t(errorMessageKey(error));
  };
}
