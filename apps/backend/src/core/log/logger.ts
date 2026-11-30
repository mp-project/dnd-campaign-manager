import pino, { type DestinationStream, type Logger, type LoggerOptions } from "pino";

import type { AppEnv } from "#core/env";
import { logContextFields } from "#core/log/logContext";
import { safeError } from "#core/log/safeError";
import { createOtelLogStream } from "#core/log/otelLogStream";
import { createPrettyStream } from "#core/log/prettyStream";
import { createSentryLogStream } from "#core/log/sentryLogStream";
import { isSentryStarted, isTelemetryStarted } from "#core/telemetry/lifecycle";

export type AppLogger = Logger;

export type LogLevel = "trace" | "debug" | "info" | "warn" | "error" | "fatal";

export type LoggerSettings = {
  level: LogLevel | "silent";
  pretty: boolean;
  /** Lowest level exported through OpenTelemetry (Grafana); null = no export. */
  exportLevel?: LogLevel | null;
  /** Lowest level sent to Sentry Logs; null = none. */
  sentryLevel?: LogLevel | null;
};

const LEVEL_ORDER: readonly (LogLevel | "silent")[] = [
  "trace",
  "debug",
  "info",
  "warn",
  "error",
  "fatal",
  "silent",
];

function lowerLevel(a: LogLevel | "silent", b: LogLevel | "silent"): LogLevel | "silent" {
  return LEVEL_ORDER.indexOf(a) <= LEVEL_ORDER.indexOf(b) ? a : b;
}

/**
 * Never logged, whatever a caller passes: credentials, codes and personal data. Request bodies are
 * not logged at all; these paths are the safety net for objects that end up in a line anyway.
 * `code` is not on the list because error codes (`err.code`, `errorCode`) must stay readable.
 */
export const REDACTED_LOG_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  'res.headers["set-cookie"]',
  "headers.authorization",
  "headers.cookie",
  "password",
  "*.password",
  "currentPassword",
  "*.currentPassword",
  "newPassword",
  "*.newPassword",
  "token",
  "*.token",
  "accessToken",
  "*.accessToken",
  "refreshToken",
  "*.refreshToken",
  "verificationCode",
  "*.verificationCode",
  "secret",
  "*.secret",
] as const;

/** Which process writes is the export's resource (`OTEL_SERVICE_NAME`), not part of the line. */
export function loggerSettingsFromEnv(env: AppEnv): LoggerSettings {
  return {
    level: env.LOG_LEVEL,
    // Readable events by default in development; stage and production always write JSON.
    pretty: env.NODE_ENV === "development" && (env.LOG_PRETTY ?? true),
    // Only once instrumentation.ts started the SDK; scripts and tests never export.
    exportLevel: isTelemetryStarted() ? env.LOG_EXPORT_LEVEL : null,
    sentryLevel: isSentryStarted() ? env.SENTRY_LOG_LEVEL : null,
  };
}

/**
 * The context of the request or task on plain lines (technical notes). A log event carries it in
 * its own fields (`actor`, `campaign`, `request`). The trace ids are not written: the OpenTelemetry
 * record of a line carries them.
 */
function mixin(mergeObject: object): Record<string, unknown> {
  return "event" in mergeObject ? {} : logContextFields();
}

function loggerOptions(settings: LoggerSettings): LoggerOptions {
  return {
    level: settings.level,
    // Service and environment are the export's resource attributes, not part of every line.
    base: null,
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: { paths: [...REDACTED_LOG_PATHS], censor: "[redacted]" },
    serializers: {
      // Without the values library errors carry (query parameters, conflicting keys, recipients).
      err: (error: unknown) => pino.stdSerializers.errWithCause(safeError(error) as Error),
      error: (error: unknown) => pino.stdSerializers.errWithCause(safeError(error) as Error),
    },
    mixin,
  };
}

/**
 * The one logger factory of the backend: API, media worker, start-up tasks and scripts.
 * `destination` is for tests that read the lines.
 */
export function createLogger(settings: LoggerSettings, destination?: DestinationStream): AppLogger {
  const options = loggerOptions(settings);

  const extra: pino.StreamEntry[] = [];
  if (settings.exportLevel) extra.push({ level: settings.exportLevel, stream: createOtelLogStream() });
  if (settings.sentryLevel) extra.push({ level: settings.sentryLevel, stream: createSentryLogStream() });

  if (destination && extra.length === 0) {
    return pino(options, destination);
  }

  const stdout = destination
    ? destination
    : settings.pretty
    ? createPrettyStream()
    : pino.destination(1);

  if (extra.length === 0) {
    return pino(options, stdout);
  }

  // stdout, Grafana and Sentry each have their own level; the logger lets through what any wants.
  const streams = settings.level === "silent" ? extra : [...extra, { level: settings.level, stream: stdout }];
  const level = streams.reduce<LogLevel | "silent">(
    (lowest, entry) => lowerLevel(lowest, entry.level as LogLevel),
    settings.level,
  );

  return pino({ ...options, level }, pino.multistream(streams));
}
