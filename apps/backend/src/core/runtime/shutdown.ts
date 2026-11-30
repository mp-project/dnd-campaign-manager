import type { FastifyBaseLogger } from "fastify";

import { getErrorReporter } from "#core/log/errorReporter";
import { logEvent } from "#core/log/events/index";
import { reportError } from "#core/log/reportError";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { shutdownTelemetry } from "#core/telemetry/lifecycle";

export type ShutdownReason = "SIGINT" | "SIGTERM" | "STARTUP_FAILURE" | "FATAL";

type ShutdownStep = { name: string; run: () => Promise<void> | void };

type ShutdownOptions = {
  /** `api`, `media-worker`, `realtime`: named in the stop line. */
  service: string;
  logger: FastifyBaseLogger;
  /** Everything, steps and flushing, has to be done by then; afterwards the process exits anyway. */
  deadlineMs: number;
  /** Replaced in tests. */
  exit?: (code: number) => void;
};

/**
 * Locally `tsx watch` and the dev runner give a process 5 s before they kill it, in the cluster
 * Kubernetes gives 30 s. The process must be done well before either.
 */
export function shutdownDeadlineMs(nodeEnv: string): number {
  return nodeEnv === "development" ? 3000 : 20_000;
}

/**
 * Terminal and `tsx watch` deliver one Ctrl+C twice within milliseconds; only a signal after this
 * pause is a second press that means "stop now".
 */
const REPEATED_SIGNAL_MS = 1000;

/** Part of the deadline kept for sending what Sentry and Grafana still hold. */
const FLUSH_SHARE = 1 / 3;
const MAX_FLUSH_MS = 2000;

/**
 * The one way a process of the app ends (API, media worker, realtime gateway): on SIGINT/SIGTERM,
 * a failed start or a fatal error it runs the registered steps (last registered first, so what
 * was started last stops first), each bounded by the deadline, then flushes the error reporter and
 * telemetry and exits. A step that fails or hangs is reported and the next one runs; at the
 * deadline the process exits whatever is still open. A second Ctrl+C exits at once.
 */
export class ProcessShutdown {
  private readonly steps: ShutdownStep[] = [];

  private running: Promise<void> | undefined;

  private firstSignalAt = 0;

  private readonly exit: (code: number) => void;

  constructor(private readonly options: ShutdownOptions) {
    this.exit = options.exit ?? ((code) => process.exit(code));
  }

  /** Registers what has to be closed; call it right after starting the thing. */
  add(name: string, run: ShutdownStep["run"]): void {
    this.steps.push({ name, run });
  }

  get isRunning(): boolean {
    return this.running !== undefined;
  }

  /** Runs the shutdown once; later calls get the same promise. */
  run(reason: ShutdownReason, exitCode = 0): Promise<void> {
    this.running ??= this.perform(reason, exitCode);
    return this.running;
  }

  installSignalHandlers(): void {
    for (const signal of ["SIGINT", "SIGTERM"] as const) {
      process.on(signal, () => this.onSignal(signal));
    }
  }

  private onSignal(signal: "SIGINT" | "SIGTERM"): void {
    const now = Date.now();

    if (!this.running) {
      this.firstSignalAt = now;
      void this.run(signal);
      return;
    }

    if (now - this.firstSignalAt >= REPEATED_SIGNAL_MS) {
      this.options.logger.warn({ signal }, "Second signal while shutting down; exiting now");
      this.exit(130);
    }
  }

  private async perform(reason: ShutdownReason, exitCode: number): Promise<void> {
    const { logger, deadlineMs } = this.options;
    const startedAt = Date.now();
    const flushMs = Math.min(MAX_FLUSH_MS, Math.round(deadlineMs * FLUSH_SHARE));
    const stepsUntil = startedAt + deadlineMs - flushMs;

    // Last resort: whatever hangs (including the flush), the process ends.
    const hardStop = setTimeout(() => {
      logger.error({ reason, deadlineMs }, "Shutdown did not finish in time; exiting");
      this.exit(exitCode || 1);
    }, deadlineMs + 500);
    hardStop.unref();

    logEvent(LOG_EVENTS.system.processStopped, { service: this.options.service, reason }, { logger });

    let code = exitCode;

    for (const step of [...this.steps].reverse()) {
      const remaining = stepsUntil - Date.now();

      if (remaining <= 0) {
        logger.warn({ step: step.name }, "Shutdown step skipped: no time left");
        code ||= 1;
        continue;
      }

      try {
        await withTimeout(Promise.resolve().then(step.run), remaining, step.name);
      } catch (error) {
        reportError(logger, error, `Shutdown step failed: ${step.name}`, { task: "shutdown" });
        code ||= 1;
      }
    }

    const flushRemaining = Math.max(200, startedAt + deadlineMs - Date.now());

    // Both resolve false on a timeout instead of throwing; the lines are lost, the exit is not.
    await Promise.all([getErrorReporter().flush(flushRemaining), shutdownTelemetry(flushRemaining)]);

    clearTimeout(hardStop);
    this.exit(code);
  }
}

function withTimeout(work: Promise<void>, timeoutMs: number, name: string): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<void>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${name} took longer than ${timeoutMs} ms`)), timeoutMs);
    timer.unref();
  });

  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}
