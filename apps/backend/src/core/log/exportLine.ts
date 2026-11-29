/** One pino line as written to stdout, parsed. */
export type PinoLine = Record<string, unknown> & { level?: unknown; time?: unknown; msg?: unknown; event?: unknown };

/** What a line is about: an event's type, else a plain line's message. */
export function lineMessage(parsed: PinoLine): string {
  if (typeof parsed.event === "string") return parsed.event;
  return typeof parsed.msg === "string" ? parsed.msg : "";
}

/** The line's time in milliseconds (pino writes it as an ISO string). */
export function lineTime(parsed: PinoLine): number {
  if (typeof parsed.time === "number") return parsed.time;
  const time = typeof parsed.time === "string" ? Date.parse(parsed.time) : Number.NaN;
  return Number.isNaN(time) ? Date.now() : time;
}
