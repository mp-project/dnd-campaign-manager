import { addLogSink, type LogLevel } from "@/core/log/logger";
import { scrubText } from "@/core/telemetry/addressPrivacy";

export type RecentLogEntry = { at: string; level: LogLevel; message: string };

const MAX_ENTRIES = 200;
const MAX_MESSAGE = 1000;
const MAX_KEYS = 12;
const SECRETS: readonly [RegExp, string][] = [
  [/eyJ[\w-]+\.[\w-]+\.[\w-]*/g, "[Token]"],
  [/\bBearer\s+\S+/gi, "Bearer [Token]"],
  [/[^\s@"'<>()]+@[^\s@"'<>()]+\.[a-z]{2,}/gi, "[E-Mail]"],
];

let entries: RecentLogEntry[] = [];

/** Tokens, mail addresses and what addresses carry in query and slug never enter the log. */
function cleaned(text: string): string {
  const masked = SECRETS.reduce((value, [pattern, replacement]) => value.replace(pattern, replacement), text);
  return scrubText(masked).slice(0, MAX_MESSAGE);
}

/**
 * A console argument as short text. Objects only with their first level: Vue hands whole component
 * trees to the console, which must neither be walked nor kept alive.
 */
function textOf(value: unknown, nested = false): string {
  if (typeof value === "string") return value;
  if (value instanceof Error) return nested ? `${value.name}: ${value.message}` : (value.stack ?? `${value.name}: ${value.message}`);
  if (typeof value !== "object" || value === null) return String(value);
  if (Array.isArray(value)) return nested ? `[${value.length}]` : `[${value.slice(0, MAX_KEYS).map((entry) => textOf(entry, true)).join(", ")}]`;
  const prototype: unknown = Object.getPrototypeOf(value);
  if (nested || (prototype !== Object.prototype && prototype !== null)) return `{${(value as object).constructor?.name ?? "Object"}}`;
  const fields = Object.entries(value).slice(0, MAX_KEYS).map(([key, entry]) => `${key}: ${textOf(entry, true)}`);
  return `{ ${fields.join(", ")} }`;
}

export function noteRecent(level: LogLevel, ...parts: readonly unknown[]): void {
  entries.push({ at: new Date().toISOString(), level, message: cleaned(parts.map((part) => textOf(part)).join(" ")) });
  if (entries.length > MAX_ENTRIES) entries = entries.slice(-MAX_ENTRIES);
}

/** What this tab noted lately, oldest first; only in memory, and sent only with a report the account writes. */
export function recentLog(): readonly RecentLogEntry[] {
  return entries;
}

export function forgetRecentLog(): void {
  entries = [];
}

/** Telemetry that a browser blocks complains on every attempt and would push everything else out. */
const isTelemetryNoise = (parts: readonly unknown[]) => typeof parts[0] === "string" && parts[0].startsWith("Faro");

const CONSOLE_LEVELS = { debug: "debug", log: "info", info: "info", warn: "warn", error: "error" } as const;

/**
 * Starts noting what the console shows and what the app logs. A value that can't be read (a getter
 * that throws) is noted as such, never the caller's problem. In development the logger writes to
 * the console itself, so its lines come from there alone.
 */
export function installRecentLog(target: Console = globalThis.console): void {
  for (const [method, level] of Object.entries(CONSOLE_LEVELS) as [keyof typeof CONSOLE_LEVELS, LogLevel][]) {
    const write = target[method].bind(target);
    target[method] = (...parts: unknown[]) => {
      write(...parts);
      try {
        if (!isTelemetryNoise(parts)) noteRecent(level, ...parts);
      } catch {
        noteRecent(level, "[unreadable]");
      }
    };
  }
  if (!import.meta.env.DEV) addLogSink(({ level, message, context }) => noteRecent(level, message, context));
}
