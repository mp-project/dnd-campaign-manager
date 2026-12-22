/**
 * Grafana Faro itself, in its own chunk: `faro.ts` imports it only after consent, so visitors
 * without consent never download it. Page views, web vitals, user actions, fetch timings and
 * traces (with `traceparent` to the API, so a click leads to the backend's trace) and the app's
 * logs from `VITE_LOG_REMOTE_LEVEL`. Errors go to Sentry only. A blocked collector switches Faro off
 * for the page after three unanswered tries.
 */
import {
  ErrorsInstrumentation,
  FetchTransport,
  type FetchTransportOptions,
  getWebInstrumentations,
  initializeFaro,
  LogLevel,
  type Faro,
  type TransportItem,
} from "@grafana/faro-web-sdk";
import { TracingInstrumentation } from "@grafana/faro-web-tracing";

import { apiOrigin } from "@/core/api/client";
import type { LogEntry, LogLevel as AppLogLevel } from "@/core/log";
import { scrubAddresses } from "@/core/telemetry/addressPrivacy";
import { toStringContext } from "@/core/telemetry/stringContext";

const FARO_LEVEL: Record<AppLogLevel, LogLevel> = {
  debug: LogLevel.DEBUG,
  info: LogLevel.INFO,
  warn: LogLevel.WARN,
  error: LogLevel.ERROR,
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The API's origin, when it is another one than the app's (production: `api.<domain>`). */
function crossOriginApi(): RegExp[] {
  const base = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";
  if (!/^https?:\/\//.test(base)) return [];
  return [new RegExp(`^${escapeRegExp(apiOrigin(base))}/`)];
}

/** Tries in a row without any answer (the first one and two retries) after which Faro is taken as blocked. */
const MAX_UNANSWERED_TRIES = 3;

type Attempt = {
  kind: "success" | "retry" | "terminal";
  failure?: { status?: number; error?: unknown };
  attemptsMade: number;
};
type PerformAttempt = (...args: unknown[]) => Promise<Attempt>;

/**
 * Faro's fetch transport that gives up on a blocked collector (ad blocker, Brave Shields, no
 * connection): tries run one at a time, and after three in a row without any answer, whichever batches they belonged to,
 * no batch tries again, every later one is dropped without a request and `onBlocked` runs once.
 * Any answer, even an error status, resets the count. `keepalive` is left to the page's unload
 * (Faro sets it there itself): a failed keepalive try would otherwise fetch twice. Counting single tries needs Faro's private
 * `performAttempt` (one try of one batch); the tests run against the real transport, so an update
 * changing it fails there.
 */
export class BlockAwareFetchTransport extends FetchTransport {
  private blocked = false;
  private unanswered = 0;

  constructor(
    options: FetchTransportOptions,
    private readonly onBlocked: () => void,
  ) {
    super({
      concurrency: 1,
      ...options,
      requestOptions: { keepalive: false, ...options.requestOptions },
    });
    const self = this as unknown as { performAttempt: PerformAttempt };
    const tryOnce = self.performAttempt.bind(this);
    self.performAttempt = async (...args) => {
      if (this.blocked)
        return {
          kind: "terminal",
          failure: { error: new Error("Faro collector blocked") },
          attemptsMade: 0,
        };
      const attempt = await tryOnce(...args);
      this.count(attempt);
      return attempt;
    };
  }

  override send(items: TransportItem[]): Promise<void> {
    return this.blocked ? Promise.resolve() : super.send(items);
  }

  override logError(...args: unknown[]): void {
    if (!this.blocked) super.logError(...args);
  }

  private count(attempt: Attempt): void {
    if (attempt.attemptsMade === 0) return;
    const answered =
      attempt.kind === "success" || attempt.failure?.status !== undefined;
    this.unanswered = answered ? 0 : this.unanswered + attempt.attemptsMade;
    if (this.blocked || this.unanswered < MAX_UNANSWERED_TRIES) return;
    this.blocked = true;
    this.onBlocked();
  }
}

export type FaroClient = {
  faro: Faro;
  sendLog(entry: LogEntry): void;
};

export function createFaroClient(options: {
  url: string;
  environment: string;
  version: string;
}): FaroClient {
  const faro = initializeFaro({
    transports: [
      new BlockAwareFetchTransport({ url: options.url }, () => faro.pause()),
    ],
    app: {
      name: "questaria-frontend",
      namespace: "questaria",
      environment: options.environment,
      version: options.version,
    },
    instrumentations: [
      // The app's logger sends its lines itself; console output stays local. Errors go to Sentry
      // only, so they are not counted twice.
      ...getWebInstrumentations({ captureConsole: false }).filter(
        (instrumentation) =>
          !(instrumentation instanceof ErrorsInstrumentation),
      ),
      new TracingInstrumentation({
        instrumentationOptions: {
          propagateTraceHeaderCorsUrls: crossOriginApi(),
        },
      }),
    ],
    // One session across tabs, kept for returning visitors (allowed with the consent).
    sessionTracking: { persistent: true },
    trackGeolocation: false,
    preventGlobalExposure: true,
    beforeSend: (item: TransportItem) => scrubAddresses(item),
  });

  return {
    faro,
    sendLog(entry) {
      faro.api.pushLog([entry.message], {
        level: FARO_LEVEL[entry.level],
        context: toStringContext(entry.context),
      });
    },
  };
}
