import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { timeZone } from "@/core/i18n/settings";

const DATE_STYLES = {
  date: { dateStyle: "medium" },
  dateLong: { dateStyle: "long" },
  dateTime: { dateStyle: "medium", timeStyle: "short" },
  time: { timeStyle: "short" },
  /** Parts of a calendar sheet: "Fr", "12", "Dez". */
  weekday: { weekday: "short" },
  day: { day: "numeric" },
  month: { month: "short" },
  /** "Freitag, 12. Dezember" */
  dayLong: { weekday: "long", day: "numeric", month: "long" },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

export type DateStyle = keyof typeof DATE_STYLES;

/** Dates and numbers in the active language and the user's time zone. Never format by hand. */
export function useFormat() {
  const { locale } = useI18n();
  // The pseudo language formats like the reference language.
  const intlLocale = computed(() => (locale.value === "qps" ? "de" : locale.value));

  /** An invalid date shows nothing; an unknown time zone falls back to the browser's. */
  function date(value: Date | string | number, style: DateStyle = "date"): string {
    const instant = new Date(value);
    if (Number.isNaN(instant.getTime())) return "";
    try {
      return new Intl.DateTimeFormat(intlLocale.value, { ...DATE_STYLES[style], timeZone: timeZone.value }).format(
        instant,
      );
    } catch {
      return new Intl.DateTimeFormat(intlLocale.value, DATE_STYLES[style]).format(instant);
    }
  }

  function number(value: number, options?: Intl.NumberFormatOptions): string {
    return new Intl.NumberFormat(intlLocale.value, options).format(value);
  }

  /** Several names as one phrase of the language: "A, B und C", or "A, B oder C" for a choice. */
  function list(items: readonly string[], type: "conjunction" | "disjunction" = "conjunction"): string {
    return new Intl.ListFormat(intlLocale.value, { style: "long", type }).format(items.filter(Boolean));
  }

  /**
   * File and storage sizes, counted in steps of 1024 as the server does, named like the plans
   * (GB, MB): 5 GiB shows as "5 GB".
   */
  function bytes(value: number): string {
    const units = ["byte", "kilobyte", "megabyte", "gigabyte", "terabyte"] as const;
    let size = Math.max(0, value);
    let unit = 0;
    while (size >= 1024 && unit < units.length - 1) {
      size /= 1024;
      unit += 1;
    }
    return new Intl.NumberFormat(intlLocale.value, {
      style: "unit",
      unit: units[unit],
      unitDisplay: "short",
      maximumFractionDigits: size < 10 && unit > 0 ? 1 : 0,
    }).format(size);
  }

  function relative(value: Date | string | number, now: Date = new Date()): string {
    if (Number.isNaN(new Date(value).getTime())) return "";
    const seconds = Math.round((new Date(value).getTime() - now.getTime()) / 1000);
    const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
      ["year", 31_536_000],
      ["month", 2_592_000],
      ["week", 604_800],
      ["day", 86_400],
      ["hour", 3_600],
      ["minute", 60],
    ];
    const format = new Intl.RelativeTimeFormat(intlLocale.value, { numeric: "auto" });
    for (const [unit, size] of units) {
      if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
    }
    return format.format(seconds, "second");
  }

  return { date, number, list, bytes, relative };
}
