import { useAppI18n } from "@/core/i18n";

/** Texts of storyline values that need more than one message. */
export function useStorylineFormat() {
  const { t } = useAppI18n();
  return {
    /** A step's duration: "45 Min.", "2 Std.", "1 Std. 30 Min.". */
    duration(minutes: number): string {
      const hours = Math.floor(minutes / 60);
      const rest = minutes % 60;
      if (!hours) return t("storylines.duration.minutes", { count: minutes });
      return rest ? t("storylines.duration.hoursMinutes", { hours, minutes: rest }) : t("storylines.duration.hours", { count: hours });
    },
  };
}
