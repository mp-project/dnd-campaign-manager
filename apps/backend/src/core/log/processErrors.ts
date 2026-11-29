import { logEvent } from "#core/log/events/index";
import { LOG_EVENTS } from "#core/log/catalog/index";
import type { FastifyBaseLogger } from "fastify";

import { getErrorReporter } from "#core/log/errorReporter";
import { installProcessLogger } from "#core/log/logContext";
import { reportError } from "#core/log/reportError";
import type { ProcessShutdown } from "#core/runtime/shutdown";
import { shutdownTelemetry } from "#core/telemetry/lifecycle";

const FLUSH_TIMEOUT_MS = 2000;

/**
 * An error nobody caught leaves the process in an unknown state: it is reported as `fatal` and
 * the process ends with 1. A process with a `ProcessShutdown` (API, media worker, gateway) runs
 * it, bounded by its deadline, so a request still running can't hold the process for minutes;
 * scripts only give the reporter and telemetry time to send. The logger also becomes the process
 * logger (log events outside a request).
 */
export function installProcessErrorHandlers(logger: FastifyBaseLogger, shutdown?: ProcessShutdown): void {
  let handled = false;

  installProcessLogger(logger);

  const handle = (kind: string) => (error: unknown) => {
    if (handled) {
      return;
    }

    handled = true;
    reportError(logger, error, `Process failed: ${kind}`, { task: "process", fatal: true });

    if (shutdown) {
      void shutdown.run("FATAL", 1);
      return;
    }

    void getErrorReporter()
      .flush(FLUSH_TIMEOUT_MS)
      // Last, so the fatal line still reaches Grafana.
      .then(() => shutdownTelemetry(FLUSH_TIMEOUT_MS))
      .finally(() => process.exit(1));
  };

  process.on("unhandledRejection", handle("unhandledRejection"));
  process.on("uncaughtException", handle("uncaughtException"));
}

/** Ends a script: a failure is reported and sets exit code 1. */
export async function runScript(
  logger: FastifyBaseLogger,
  task: string,
  work: () => Promise<void>,
): Promise<void> {
  installProcessErrorHandlers(logger);
  const started = Date.now();

  try {
    logEvent(LOG_EVENTS.system.scriptStarted, { name: task }, { logger });
    await work();
    logEvent(LOG_EVENTS.system.scriptCompleted, { name: task, durationMs: Date.now() - started }, { logger });
  } catch (error) {
    reportError(logger, error, "Script failed", { task });
    process.exitCode = 1;
  } finally {
    await getErrorReporter().flush(FLUSH_TIMEOUT_MS);
  }
}
