import { logEvent } from "#core/log/events/index";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";

import type { Pool } from "pg";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { type AppEnv, getEnv } from "#core/env";
import { eventQueue, observeEventMetrics, pruneOutbox, relayOutbox, startEventWorker } from "#core/events/jobs";
import { OutboxSignal } from "#core/events/outboxSignal";
import { runWithLogContext } from "#core/log/logContext";
import { type AppLogger, createLogger, loggerSettingsFromEnv } from "#core/log/logger";
import { installProcessErrorHandlers } from "#core/log/processErrors";
import { reportError } from "#core/log/reportError";
import { closeRedisClient, createRedisClient } from "#core/redis/client";
import { warnMissingIntegrations } from "#core/runtime/integrations";
import { ProcessShutdown, shutdownDeadlineMs } from "#core/runtime/shutdown";
import { createStoragePortFromEnv } from "#core/storage/index";
import { appContainerOf, buildApp } from "#src/app";
import { MediaRepository } from "#src/modules/media/domain/repository/MediaRepository";
import { MediaVariantService } from "#src/modules/media/service/MediaVariantService";
import { MediaScanService } from "#src/modules/media/service/MediaScanService";
import type { RealtimeBroker } from "#core/realtime/index";
import { createMalwareScannerFromEnv } from "#core/scanner/index";

const IDLE_DELAY_MS = 3000;
/**
 * The relay sleeps until an action writes to the outbox (`OutboxSignal`); it still looks this
 * often for rows to relay again, the hourly pruning and notifications it may have missed.
 */
const RELAY_IDLE_DELAY_MS = 30_000;
/** Without the listener (connection lost) the relay asks this often, as it always did. */
const RELAY_FALLBACK_DELAY_MS = 1000;
const PRUNE_INTERVAL_MS = 3600 * 1000;

/**
 * Runs `step` until the signal stops it, waiting `idle` (a pause in ms, or a function that waits)
 * whenever it found nothing to do. A
 * failure (usually the database) is reported once per series, then a warning until a step
 * succeeds again; the loop waits and tries again instead of ending.
 */
async function poll(
  logger: AppLogger,
  task: string,
  signal: AbortSignal,
  idle: number | ((signal: AbortSignal) => Promise<void>),
  step: () => Promise<boolean>,
): Promise<void> {
  let failing = false;

  while (!signal.aborted) {
    const worked = await runWithLogContext({ task }, step)
      .then((result) => {
        failing = false;
        return result;
      })
      .catch((error: unknown) => {
        if (failing) {
          logger.warn({ err: error, task }, "Worker task still failing");
        } else {
          reportError(logger, error, "Worker task failed", { task });
        }
        failing = true;

        return false;
      });

    if (!worked) {
      // Aborting the wait is how the loop stops; there is nothing to handle.
      await (typeof idle === "number"
        ? sleep(idle, undefined, { signal }).catch(() => undefined)
        : idle(signal));
    }
  }
}

/**
 * Durable event handlers: relays the outbox into the job queue and runs the jobs. The handlers are
 * the ones the modules register, so the worker builds the app's wiring (without serving requests).
 * Returns a function that stops everything after the running jobs.
 */
async function startDurableEvents(
  env: AppEnv & { REDIS_URL: string },
  logger: AppLogger,
  pool: Pool,
  signal: AbortSignal,
): Promise<{ loop: Promise<void>; close: () => Promise<void>; realtime: RealtimeBroker }> {
  const app = buildApp({ env, logger, pool, closePoolOnShutdown: false });
  await app.ready();

  const container = appContainerOf(app);
  const bus = container.ports.eventBus;
  const queueConnection = createRedisClient(env.REDIS_URL, logger, "jobs-queue");
  const workerConnection = createRedisClient(env.REDIS_URL, logger, "jobs-worker", {
    blocking: true,
  });
  const queue = eventQueue(queueConnection);
  const worker = startEventWorker({
    connection: workerConnection,
    db: container.db,
    bus,
    logger: app.log,
  });
  const stopMetrics = observeEventMetrics(container.db, queue);
  let prunedAt = 0;
  const outboxSignal = new OutboxSignal(pool, logger);

  outboxSignal.start();

  const idle = (stop: AbortSignal) =>
    outboxSignal.wait(RELAY_IDLE_DELAY_MS, RELAY_FALLBACK_DELAY_MS, stop);
  const loop = poll(logger, "events.relay", signal, idle, async () => {
    if (Date.now() - prunedAt > PRUNE_INTERVAL_MS) {
      const deleted = await pruneOutbox(container.db);
      if (deleted > 0) logEvent(LOG_EVENTS.job.outboxPruned, { deleted }, { logger });
      prunedAt = Date.now();
    }

    return (await relayOutbox(container.db, bus, queue)) > 0;
  });

  // The modules' regular work (reminders …), each in its own loop.
  const scheduled = container.schedules.list().map((task) =>
    poll(logger, task.name, signal, task.intervalMs, async () => {
      await task.run(new Date());
      return false;
    }),
  );

  return {
    loop: Promise.all([loop, ...scheduled]).then(() => undefined),
    realtime: container.ports.realtime,
    close: async () => {
      stopMetrics();
      await outboxSignal.close();
      await worker.close();
      await queue.close();
      await closeRedisClient(workerConnection);
      await closeRedisClient(queueConnection);
      await app.close();
    },
  };
}

/**
 * Scans new files (with a scanner), generates image variants and runs the durable event handlers until the shutdown stops it
 * (signal or fatal error); a job in progress still finishes within its deadline.
 */
async function runWorker(): Promise<void> {
  const env = getEnv();
  const logger = createLogger(loggerSettingsFromEnv(env));
  const pool = createPgPool(env.DATABASE_URL);
  const stop = new AbortController();
  const shutdown = new ProcessShutdown({ service: "media-worker", logger, deadlineMs: shutdownDeadlineMs(env.NODE_ENV) });

  installProcessErrorHandlers(logger, shutdown);
  shutdown.installSignalHandlers();
  // Steps run last registered first: the loops stop, then the queue, then the database.
  shutdown.add("database", () => pool.end());

  const db = createDrizzleDb(pool);
  const repository = new MediaRepository();
  const storage = createStoragePortFromEnv(env);
  const scanner = createMalwareScannerFromEnv(env);

  // Without S3 no upload completes, so there is nothing to process; the worker keeps polling.
  warnMissingIntegrations(logger, env, ["storage", "push", "scanner"]);

  const { REDIS_URL } = env;
  const events = REDIS_URL
    ? await startDurableEvents({ ...env, REDIS_URL }, logger, pool, stop.signal)
    : undefined;
  // A file became showable (scanned, smaller copies made): open pages of its campaign load it.
  const announce = (campaignId: string | null) => {
    if (campaignId) events?.realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "media", campaignId });
  };
  const variants = new MediaVariantService(db, repository, storage, logger, announce);
  // Without a scanner new files are READY at once (the API decides by the same setting).
  const scans = scanner ? new MediaScanService(db, repository, storage, scanner, logger, undefined, announce) : undefined;

  if (events) {
    shutdown.add("events", () => events.close());
  } else {
    logger.warn(
      { integration: "jobs", missing: ["REDIS_URL"] },
      "Integration not configured: durable event handlers don't run, their events wait in the outbox",
    );
  }

  logEvent(LOG_EVENTS.system.processStarted, { service: "media-worker" }, { logger });

  const loops = Promise.all([
    scans ? poll(logger, "media.scan", stop.signal, IDLE_DELAY_MS, () => scans.processNext()) : undefined,
    poll(logger, "media.variants", stop.signal, IDLE_DELAY_MS, () => variants.processNext()),
    events?.loop,
  ]);

  // A variant or relay step in progress still finishes, within the shutdown's deadline.
  shutdown.add("loops", async () => {
    stop.abort();
    await loops;
  });
}

const isInvokedDirectly = process.argv[1]
  ? fileURLToPath(import.meta.url) === process.argv[1]
  : false;

if (isInvokedDirectly) {
  void runWorker();
}
