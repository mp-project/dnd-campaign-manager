import { useAppI18n } from "@/core/i18n";

import type { LocationWay } from "./api";

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;

/** Texts of a place's values. */
export function useLocationFormat() {
  const { t } = useAppI18n();

  /** A travel time as days, hours and minutes ("1 Tag 3 Std."), leaving out what is zero. */
  function duration(minutes: number): string {
    const days = Math.floor(minutes / MINUTES_PER_DAY);
    const hours = Math.floor((minutes % MINUTES_PER_DAY) / MINUTES_PER_HOUR);
    const rest = minutes % MINUTES_PER_HOUR;
    const parts = [
      days ? t("locations.duration.days", days, { count: days }) : "",
      hours ? t("locations.duration.hours", { count: hours }) : "",
      rest || minutes === 0 ? t("locations.duration.minutes", { count: rest }) : "",
    ];
    return parts.filter(Boolean).join(" ");
  }

  // i18n-dynamic: locations.travelModes.*, locations.dangers.*
  /** How long, how and how dangerous a way is, as one line; empty when nothing is known. */
  function wayFacts(way: Pick<LocationWay, "travelMinutes" | "travelMode" | "danger">): string {
    return [
      way.travelMinutes !== null ? duration(way.travelMinutes) : "",
      way.travelMode ? t(`locations.travelModes.${way.travelMode}`) : "",
      way.danger ? t(`locations.dangers.${way.danger}`) : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }

  return { duration, wayFacts };
}
