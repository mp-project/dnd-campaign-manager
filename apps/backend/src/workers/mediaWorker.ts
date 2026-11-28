import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";

import type { Pool } from "pg";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { type AppEnv, getEnv } from "#core/env";
import { eventQueue, pruneOutbox, relayOutbox, startEventWorker } from "#core/events/jobs";
import { runWithLogContext } from "#core/log/logContext";
import { getErrorReporter } from "#core/log/errorReporter";
import { type AppLogger, createLogger, loggerSettingsFromEnv } from "#core/log/logger";
import { installProcessErrorHandlers } from "#core/log/processErrors";
import { reportError } from "#core/log/reportError";
import { closeRedisClient, createRedisClient } from "#core/redis/client";
import { warnMissingIntegrations } from "#core/runtime/integrations";
import { createStoragePortFromEnv } from "#core/storage/index";
import { shutdownTelemetry } from "#core/telemetry/lifecycle";
import { appContainerOf, buildApp } from "#src/app";
import { MediaRepository } from "#src/modules/media/domain/repository/MediaRepository";
import { MediaVariantService } from "#src/modules/media/service/MediaVariantService";

const IDLE_DELAY_MS = 3000;
const RELAY_IDLE_DELAY_MS = 1000;
const PRUNE_INTERVAL_MS = 3600 * 1000;

/**
 * Runs `step` until the signal stops it, waiting `idleMs` whenever it found nothing to do. A
 * failure (usually the database) is reported once per series, then a warning until a step
 * succeeds again; the loop waits and tries again instead of ending.
 */
async function poll(
  logger: AppLogger,
  task: string,
  signal: AbortSignal,
  idleMs: number,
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
      await sleep(idleMs, undefined, { signal }).catch(() => undefined);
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
): Promise<{ loop: Promise<void>; close: () => Promise<void> }> {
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
  let prunedAt = 0;

  const loop = poll(logger, "events.relay", signal, RELAY_IDLE_DELAY_MS, async () => {
    if (Date.now() - prunedAt > PRUNE_INTERVAL_MS) {
      await pruneOutbox(container.db);
      prunedAt = Date.now();
    }

    return (await relayOutbox(container.db, bus, queue)) > 0;
  });

  return {
    loop,
    close: async () => {
      await worker.close();
      await queue.close();
      await closeRedisClient(workerConnection);
      await closeRedisClient(queueConnection);
      await app.close();
    },
  };
}

/**
 * Generates image variants and runs the durable event handlers until it gets a signal to stop; a
 * job in progress still finishes.
 */
async function runWorker(): Promise<void> {
  const env = getEnv();
  const logger = createLogger(loggerSettingsFromEnv(env, "media-worker"));
  const pool = createPgPool(env.DATABASE_URL);
  const stop = new AbortController();

  installProcessErrorHandlers(logger, () => pool.end());
  process.once("SIGTERM", () => stop.abort());
  process.once("SIGINT", () => stop.abort());

  const variants = new MediaVariantService(
    createDrizzleDb(pool),
    new MediaRepository(),
    createStoragePortFromEnv(env),
    logger,
  );

  // Without S3 no upload completes, so there is nothing to process; the worker keeps polling.
  warnMissingIntegrations(logger, env, ["storage", "push"]);

  const { REDIS_URL } = env;
  const events = REDIS_URL
    ? await startDurableEvents({ ...env, REDIS_URL }, logger, pool, stop.signal)
    : undefined;

  if (!events) {
    logger.warn(
      { integration: "jobs", missing: ["REDIS_URL"] },
      "Integration not configured: durable event handlers don't run, their events wait in the outbox",
    );
  }

  logger.info("Media worker started");

  try {
    await Promise.all([
      poll(logger, "media.variants", stop.signal, IDLE_DELAY_MS, () => variants.processNext()),
      events?.loop,
    ]);
  } finally {
    await events?.close();
    await pool.end();
    logger.info("Media worker stopped");
    await getErrorReporter().flush();
    await shutdownTelemetry();
  }
}

const isInvokedDirectly = process.argv[1]
  ? fileURLToPath(import.meta.url) === process.argv[1]
  : false;

if (isInvokedDirectly) {
  void runWorker();
}
