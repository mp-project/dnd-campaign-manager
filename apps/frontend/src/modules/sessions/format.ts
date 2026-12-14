import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import type { SessionListItem } from "./api";

/** Texts of a session's values, in the reader's language and time zone. */
export function useSessionFormat() {
  const { t } = useAppI18n();
  const { date } = useFormat();

  /** "Freitag, 12. Dezember · 19:00 – 23:00", or the start alone with an open end. */
  function when(session: Pick<SessionListItem, "startsAt" | "endsAt">): string {
    const day = date(session.startsAt, "dayLong");
    const start = date(session.startsAt, "time");
    if (!session.endsAt) return t("sessions.format.from", { day, start });
    const sameDay = date(session.startsAt, "date") === date(session.endsAt, "date");
    return sameDay
      ? t("sessions.format.range", { day, start, end: date(session.endsAt, "time") })
      : t("sessions.format.rangeDays", { day, start, end: date(session.endsAt, "dateTime") });
  }

  /** "Online", "Vor Ort · Bei Tom" … */
  function where(session: Pick<SessionListItem, "mode" | "place">): string {
    // i18n-dynamic: sessions.modes.*
    const mode = t(`sessions.modes.${session.mode}`);
    return session.place ? `${mode} · ${session.place}` : mode;
  }

  /** "3 Std. 30 Min. gespielt", or nothing noted. */
  function played(played: { minutes: number | null }): string {
    if (!played.minutes) return t("sessions.format.played");
    const hours = Math.floor(played.minutes / 60);
    const minutes = played.minutes % 60;
    return t("sessions.format.playedFor", { hours, minutes });
  }

  /** "Session 4" */
  const label = (session: Pick<SessionListItem, "number">) => t("sessions.label", { number: session.number });

  return { when, where, label, played };
}
