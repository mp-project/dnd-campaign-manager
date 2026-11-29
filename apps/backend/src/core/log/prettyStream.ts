import type { DestinationStream } from "pino";

import type { PinoLine } from "#core/log/exportLine";

const LEVELS: Record<number, [string, string]> = {
  10: ["TRACE", "90"],
  20: ["DEBUG", "34"],
  30: ["INFO ", "32"],
  40: ["WARN ", "33"],
  50: ["ERROR", "31"],
  60: ["FATAL", "35"],
};

/** Written in this order after the event's type; the subject comes after `eventId`. */
const HEAD = ["actor", "eventId"] as const;
const TAIL = ["error", "err", "campaign", "request", "cause", "outcome"] as const;
const SKIPPED = new Set(["level", "time", "msg", "event", "pid", "hostname", "security"]);

const INDENT = "    ";
const KEY_WIDTH = 10;

type Paint = (code: string, text: string) => string;

function painter(colors: boolean): Paint {
  return colors ? (code, text) => `\u001b[${code}m${text}\u001b[0m` : (_code, text) => text;
}

function clock(time: unknown): string {
  const date = new Date(typeof time === "number" || typeof time === "string" ? time : Date.now());
  const pad = (value: number, length = 2) => String(value).padStart(length, "0");

  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

function actorText(actor: unknown): string {
  if (typeof actor === "string") return actor;

  const { id, role } = (actor ?? {}) as { id?: unknown; role?: unknown };

  return role ? `${String(id)} (${String(role)})` : String(id);
}

/** A value below its key: strings as they are, objects as indented JSON. */
function valueText(value: unknown): string {
  if (typeof value === "string") return value;

  return JSON.stringify(value, null, 2).replaceAll("\n", `\n${INDENT}`);
}

/** An error with its message first and the stack below, dimmed. */
function errorText(error: unknown, paint: Paint): string {
  if (!error || typeof error !== "object") return valueText(error);

  const { type, message, stack, ...rest } = error as { type?: unknown; message?: unknown; stack?: unknown };
  const head = `${String(type ?? "Error")}: ${String(message ?? "")}`;
  const frames =
    typeof stack === "string"
      ? stack
          .split("\n")
          .slice(1)
          .map((frame) => `\n${INDENT}  ${paint("2", frame.trim())}`)
          .join("")
      : "";
  const more = Object.keys(rest).length > 0 ? `\n${INDENT}  ${valueText(rest).replaceAll("\n", "\n  ")}` : "";

  return `${paint("31", head)}${frames}${more}`;
}

/**
 * One line of the terminal output: time, level and what happened, then who, the event id, what it
 * was about, an error and where it belongs, one per line. Plain lines (technical notes) show their
 * message and their fields the same way.
 */
export function formatLine(line: string, colors = false): string {
  let parsed: PinoLine;

  try {
    parsed = JSON.parse(line) as PinoLine;
  } catch {
    // Not one of ours (a library writing to the stream): shown as it came.
    return line.endsWith("\n") ? line : `${line}\n`;
  }

  const paint = painter(colors);
  const [label, color] = LEVELS[typeof parsed.level === "number" ? parsed.level : 30] ?? LEVELS[30]!;
  const title = typeof parsed.event === "string" ? paint("1;36", parsed.event) : String(parsed.msg ?? "");
  const marks = parsed.security === true ? `  ${paint("35", "[security]")}` : "";
  const rows: string[] = [`${paint("2", clock(parsed.time))} ${paint(color, label)} ${title}${marks}`];

  // Long names (`campaignInvitation`) keep one space before their value.
  const row = (key: string, text: string) =>
    rows.push(`${INDENT}${paint("2", `${key}:`.padEnd(Math.max(KEY_WIDTH, key.length + 2)))}${text}`);
  const keys = Object.keys(parsed).filter((key) => !SKIPPED.has(key));
  const middle = keys.filter((key) => !(HEAD as readonly string[]).includes(key) && !(TAIL as readonly string[]).includes(key));

  for (const key of HEAD) {
    if (key in parsed) row(key, key === "actor" ? actorText(parsed.actor) : valueText(parsed[key]));
  }

  for (const key of middle) row(key, valueText(parsed[key]));

  for (const key of TAIL) {
    if (!(key in parsed)) continue;
    row(key === "err" ? "error" : key, key === "error" || key === "err" ? errorText(parsed[key], paint) : valueText(parsed[key]));
  }

  return `${rows.join("\n")}\n`;
}

/** The terminal destination for development (`LOG_PRETTY`); stage and production write JSON. */
export function createPrettyStream(output: NodeJS.WritableStream = process.stdout): DestinationStream {
  const colors = "isTTY" in output && output.isTTY === true && process.env.NO_COLOR === undefined;

  return {
    write(line: string) {
      output.write(formatLine(line, colors));
    },
  };
}
