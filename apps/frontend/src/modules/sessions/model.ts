import type { BadgeTone } from "@/components/base/types";
import type { IconName } from "@/components/base/iconNames";

import type { SessionAnswer, SessionListItem, SessionState } from "./api";

export const SESSION_ANSWERS = ["YES", "MAYBE", "NO"] as const satisfies readonly SessionAnswer[];

/** How an answer looks; `null` is "no answer yet". */
export const ANSWER_LOOK: Record<SessionAnswer | "OPEN", { tone: BadgeTone; icon: IconName }> = {
  YES: { tone: "ok", icon: "ui-check" },
  MAYBE: { tone: "warn", icon: "ui-hourglass" },
  NO: { tone: "danger", icon: "aktion-schliessen" },
  OPEN: { tone: "neutral", icon: "ui-clock" },
};

export const STATE_LOOK: Record<SessionState, { tone: BadgeTone; icon: IconName }> = {
  DRAFT: { tone: "neutral", icon: "aktion-bearbeiten" },
  INVITED: { tone: "blue", icon: "ui-mail" },
  CANCELLED: { tone: "danger", icon: "aktion-schliessen" },
  PLAYED: { tone: "ok", icon: "ui-check-circle" },
};

/** Whether the session can be closed as played: it took place (started), and is neither called off nor closed. */
export function canClose(session: Pick<SessionListItem, "state" | "startsAt">, now = Date.now()): boolean {
  return (session.state === "DRAFT" || session.state === "INVITED") && !isUpcoming(session, now);
}

/** "3 Std. 30 Min." as hours and minutes, for the duration of a played session. */
export function hoursAndMinutes(minutes: number): { hours: number; minutes: number } {
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

/** The answer of each participant, open where there is none, in the order they were invited. */
export function answersOf(session: Pick<SessionListItem, "participantIds" | "answers">) {
  const byUser = new Map(session.answers.map((answer) => [answer.userId, answer.response]));
  return session.participantIds.map((userId) => ({ userId, response: byUser.get(userId) ?? null }));
}

/** How many said yes, maybe, no, and how many haven't answered. */
export function answerCounts(session: Pick<SessionListItem, "participantIds" | "answers">) {
  const counts = { YES: 0, MAYBE: 0, NO: 0, OPEN: 0 };
  for (const entry of answersOf(session)) counts[entry.response ?? "OPEN"] += 1;
  return counts;
}

/** Whether the session's start lies ahead (a session that started counts as past). */
export const isUpcoming = (session: Pick<SessionListItem, "startsAt">, now = Date.now()) => new Date(session.startsAt).getTime() > now;

/**
 * Whether the reader may still answer: invited, not started, invited themselves, and the campaign
 * takes writes (a read-only one refuses answers like every other change).
 */
export function canAnswer(
  session: Pick<SessionListItem, "state" | "startsAt" | "participantIds">,
  userId: string | null,
  readOnly = false,
): boolean {
  return !readOnly && !!userId && session.state === "INVITED" && isUpcoming(session) && session.participantIds.includes(userId);
}

const pad = (value: number) => String(value).padStart(2, "0");

/** The wall clock of an instant in a time zone, as parts. */
function partsIn(instant: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(instant);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return { year: value("year"), month: value("month"), day: value("day"), hour: value("hour"), minute: value("minute") };
}

/**
 * The value of a `datetime-local` field for an instant, in the account's time zone (not the
 * browser's), so the game master plans in the zone the app shows times in. Empty for none.
 */
export function zonedInputOf(iso: string | null, timeZone: string): string {
  if (!iso) return "";
  const parts = partsIn(new Date(iso), timeZone);
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

/**
 * The instant a `datetime-local` value means in the account's time zone; null when empty or not a
 * time. Corrects the zone's offset twice, so a value near a clock change lands on the right side.
 */
export function instantOfZonedInput(value: string, timeZone: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number) as [number, number, number, number, number];
  const wanted = Date.UTC(year, month - 1, day, hour, minute);
  let guess = wanted;
  for (let step = 0; step < 2; step += 1) {
    const shown = partsIn(new Date(guess), timeZone);
    guess += wanted - Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute);
  }
  return Number.isNaN(guess) ? null : new Date(guess).toISOString();
}

const HOUR = 3_600_000;

/**
 * The session an instant belongs to, by the chronicle's rule (`SessionsRepository.findAt`): not
 * called off, from an hour before its start to two hours after its end (start + 4 h without one),
 * the nearest start winning; null between sessions. Only sessions the reader sees count.
 */
export function sessionAt<S extends Pick<SessionListItem, "state" | "startsAt" | "endsAt">>(
  sessions: readonly S[],
  instant: string,
): S | null {
  const at = new Date(instant).getTime();
  let best: S | null = null;
  let distance = Infinity;
  for (const session of sessions) {
    if (session.state === "CANCELLED") continue;
    const start = new Date(session.startsAt).getTime();
    const end = session.endsAt ? new Date(session.endsAt).getTime() : start + 4 * HOUR;
    if (at < start - HOUR || at > end + 2 * HOUR) continue;
    if (Math.abs(start - at) < distance) {
      best = session;
      distance = Math.abs(start - at);
    }
  }
  return best;
}
