import { computed } from "vue";

import { useAppI18n } from "@/core/i18n";

/** The section "Verlauf" every content editor ends with (after "Verknüpfungen"). */
export function useHistorySection() {
  const { t } = useAppI18n();
  return computed(() => ({ id: "history" as const, label: t("history.section"), icon: "ui-clock" as const, description: t("history.sectionHint") }));
}
