import { useAppI18n } from "@/core/i18n";

import { blockingUsagesOf, errorMessageKey, hiddenUsagesOf } from "./errors";

/**
 * What still uses content that may not be archived or deleted (409): the names the reader may see,
 * then how many more there are that they may not ("einem weiteren Inhalt, den du nicht siehst");
 * empty for every other error.
 */
export function useUsageNames() {
  const { t } = useAppI18n();
  return (error: unknown): string[] => {
    const hidden = hiddenUsagesOf(error);
    return [...blockingUsagesOf(error), ...(hidden ? [t("errors.reasons.hiddenUsages", hidden)] : [])];
  };
}

/**
 * The text for a failed action, where the API says more than its code: content still in use names
 * what uses it ("Wird noch verwendet von: Magier, Feuermagier"); everything else is
 * `errorMessageKey`'s text.
 */
export function useErrorText() {
  const { t } = useAppI18n();
  const usageNames = useUsageNames();
  return (error: unknown): string => {
    const blocking = usageNames(error);
    return blocking.length ? t("errors.reasons.inUse", { names: blocking.join(", ") }) : t(errorMessageKey(error));
  };
}
