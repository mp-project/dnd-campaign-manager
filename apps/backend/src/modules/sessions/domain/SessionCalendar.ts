/**
 * A session as calendar entry (iCalendar, RFC 5545): one event a calendar app imports or updates.
 * The uid stays the session's, and `SEQUENCE` its version, so an app replaces the entry it already has
 * when the session is downloaded or mailed again; a session called off goes out as `STATUS:CANCELLED`
 * with a higher `SEQUENCE` (still `METHOD:PUBLISH`: a `CANCEL` needs organizer and attendees, which
 * calendar apps otherwise ignore).
 * Times are written in UTC; the app shows them in its own time zone. Pure, no database.
 */
type SessionCalendarInput = {
  sessionId: string;
  version: number;
  number: number;
  name: string;
  campaignName: string;
  startsAt: Date;
  /** Without an end the entry is a point in time (no length is invented). */
  endsAt: Date | null;
  mode: "ONLINE" | "IN_PERSON";
  place: string | null;
  /** The announcement for the players, as typed (Markdown stays readable as text). */
  description: string;
  url: string;
  cancelled: boolean;
  /** When the entry was written (`DTSTAMP`). */
  now: Date;
};

const PRODUCT_ID = "-//Questaria//Sessions//DE";
const UID_DOMAIN = "sessions.questaria";

function utc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Text values escape backslash, semicolon, comma and line breaks. */
function escapeText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/** Lines longer than 75 octets continue on the next line after a space (never inside a character). */
function fold(line: string): string {
  const parts: string[] = [];
  let current = "";
  let octets = 0;

  for (const character of line) {
    const size = Buffer.byteLength(character, "utf8");
    if (octets + size > (parts.length === 0 ? 75 : 74)) {
      parts.push(current);
      current = "";
      octets = 0;
    }
    current += character;
    octets += size;
  }
  parts.push(current);

  return parts.join("\r\n ");
}

export function sessionCalendar(input: SessionCalendarInput): string {
  const location = input.place ?? (input.mode === "ONLINE" ? "Online" : null);
  const description = [input.description.trim(), input.url].filter((part) => part.length > 0).join("\n\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${PRODUCT_ID}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${input.sessionId}@${UID_DOMAIN}`,
    `SEQUENCE:${input.version}`,
    `DTSTAMP:${utc(input.now)}`,
    `DTSTART:${utc(input.startsAt)}`,
    ...(input.endsAt ? [`DTEND:${utc(input.endsAt)}`] : []),
    `SUMMARY:${escapeText(`Session ${input.number}: ${input.name} · ${input.campaignName}`)}`,
    ...(location ? [`LOCATION:${escapeText(location)}`] : []),
    `DESCRIPTION:${escapeText(description)}`,
    `URL:${input.url}`,
    `STATUS:${input.cancelled ? "CANCELLED" : "CONFIRMED"}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return `${lines.map(fold).join("\r\n")}\r\n`;
}

/** The file name a download or attachment gets. */
export function sessionCalendarFileName(number: number): string {
  return `session-${number}.ics`;
}
