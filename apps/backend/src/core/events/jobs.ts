import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import { Queue, Worker, type JobsOptions } from "bullmq";
import { and, asc, eq, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";

import type { AppDatabase } from "#core/db/pool";
import { eventOutbox, type EventOutboxRow } from "#core/db/schemas/eventOutbox.table";
import type { DomainEvent } from "#core/events/DomainEvent";
import type { EventBus } from "#core/events/EventBus";
import { runWithLogContext } from "#core/log/logContext";
import { reportError } from "#core/log/reportError";
import type { Redis } from "#core/redis/client";
import { appMetrics, observeGauges } from "#core/telemetry/metrics";

/** The queue of durable event handlers: one job per outbox row of a handler. */
const EVENT_QUEUE = "events";

/**
 * Ten tries with growing pauses (10 s, 20 s, … about 85 minutes for the last), so a mail server
 * or push service that is away for a while doesn't lose anything. Finished jobs stay a week and
 * failed ones a month: while a job exists, its id keeps another relay of the row from adding it
 * again.
 */
const EVENT_JOB_OPTIONS = {
  attempts: 10,
  backoff: { type: "exponential", delay: 10_000 },
  removeOnComplete: { age: 7 * 24 * 3600 },
  removeOnFail: { age: 30 * 24 * 3600 },
} as const satisfies JobsOptions;

/**
 * A row still open this long after its relay is handed to the queue again: Redis may have lost
 * the job (in the cluster it keeps no disk). A job that still exists is not added twice.
 */
const OUTBOX_RELAY_AGAIN_MS = 10 * 60 * 1000;

/**
 * How often a job whose worker died under it (killed for its memory, a deployment) runs again
 * before the queue gives it up; such a run counts no try. Handlers are idempotent by event id, and
 * long ones (imports) go on from where they stopped.
 */
const STALLED_RUNS_AGAIN = 2;

/** Finished rows (completed or given up) are kept a day for looking into, then deleted. */
export const OUTBOX_RETENTION_MS = 24 * 3600 * 1000;

/** The event as it travels in a job: JSON, so the time is a string. */
type EventJobData = {
  outboxId: string;
  event: Omit<DomainEvent, "occurredAt"> & { occurredAt: string };
};

function toJobData(row: EventOutboxRow): EventJobData {
  return {
    outboxId: row.id,
    event: {
      id: row.eventId,
      name: row.name,
      occurredAt: row.occurredAt.toISOString(),
      campaignId: row.campaignId,
      actorId: row.actorId,
      actionId: row.actionId,
      payload: row.payload,
    },
  };
}

export function eventQueue(connection: Redis): Queue<EventJobData> {
  return new Queue<EventJobData>(EVENT_QUEUE, { connection });
}

/**
 * Replaces reported events (rows without handler) by one row per durable handler registered here
 * and marks the event row done; an event no handler waits for is only marked. Returns how many
 * events were expanded.
 */
async function expandReportedEvents(
  tx: AppDatabase,
  bus: EventBus,
  now: Date,
  limit: number,
): Promise<number> {
  const reported = await tx
    .select()
    .from(eventOutbox)
    .where(and(isNull(eventOutbox.handler), isNull(eventOutbox.completedAt)))
    .orderBy(asc(eventOutbox.createdAt))
    .limit(limit)
    .for("update", { skipLocked: true });

  if (reported.length === 0) {
    return 0;
  }

  const rows = reported.flatMap((event) =>
    bus.durableHandlersFor(event.name).map((handler) => ({
      eventId: event.eventId,
      handler,
      name: event.name,
      campaignId: event.campaignId,
      actorId: event.actorId,
      actionId: event.actionId,
      occurredAt: event.occurredAt,
      payload: event.payload,
      createdAt: event.createdAt,
    })),
  );

  if (rows.length > 0) {
    await tx.insert(eventOutbox).values(rows).onConflictDoNothing();
  }

  await tx
    .update(eventOutbox)
    .set({ completedAt: now })
    .where(
      inArray(
        eventOutbox.id,
        reported.map((event) => event.id),
      ),
    );

  return reported.length;
}

/**
 * One round of the relay, in one transaction: expands reported events into rows per handler, then
 * hands the oldest open handler rows to the queue (never relayed, or relayed long ago and still
 * open) and notes the relay. The rows stay locked meanwhile (`skip locked`), so several workers
 * relay different rows; when Redis refuses, the transaction rolls back and the next round tries
 * again. Returns how many rows it expanded or relayed.
 */
export async function relayOutbox(
  db: AppDatabase,
  bus: EventBus,
  queue: Queue<EventJobData>,
  options: { limit?: number; now?: Date } = {},
): Promise<number> {
  const now = options.now ?? new Date();
  const limit = options.limit ?? 100;

  return db.transaction(async (tx) => {
    const expanded = await expandReportedEvents(tx, bus, now, limit);
    const rows = await tx
      .select()
      .from(eventOutbox)
      .where(
        and(
          isNotNull(eventOutbox.handler),
          isNull(eventOutbox.completedAt),
          isNull(eventOutbox.failedAt),
          or(
            isNull(eventOutbox.relayedAt),
            lt(eventOutbox.relayedAt, new Date(now.getTime() - OUTBOX_RELAY_AGAIN_MS)),
          ),
        ),
      )
      .orderBy(asc(eventOutbox.createdAt))
      .limit(limit)
      .for("update", { skipLocked: true });

    if (expanded > 0) appMetrics.events.relayed.add(expanded, { step: "expanded" });

    if (rows.length === 0) {
      return expanded;
    }

    await queue.addBulk(
      rows.map((row) => ({
        // Only handler rows are selected.
        name: row.handler ?? "",
        data: toJobData(row),
        opts: { ...EVENT_JOB_OPTIONS, jobId: row.id },
      })),
    );

    await tx
      .update(eventOutbox)
      .set({ relayedAt: now })
      .where(
        inArray(
          eventOutbox.id,
          rows.map((row) => row.id),
        ),
      );

    appMetrics.events.relayed.add(rows.length, { step: "relayed" });

    return expanded + rows.length;
  });
}

/** Deletes rows finished (completed or given up) longer ago than the retention; returns how many. */
export async function pruneOutbox(db: AppDatabase, now = new Date()): Promise<number> {
  const before = new Date(now.getTime() - OUTBOX_RETENTION_MS);
  const deleted = await db
    .delete(eventOutbox)
    .where(
      or(
        and(isNotNull(eventOutbox.completedAt), lt(eventOutbox.completedAt, before)),
        and(isNotNull(eventOutbox.failedAt), lt(eventOutbox.failedAt, before)),
      ),
    )
    .returning({ id: eventOutbox.id });

  return deleted.length;
}

/**
 * Runs the durable handlers from the queue and notes the outcome in the outbox. The connection
 * must be a blocking one (`createRedisClient(..., { blocking: true })`), because the worker waits
 * for jobs. A failure is a warning while tries are left and reported once the last one failed.
 */
export function startEventWorker(params: {
  connection: Redis;
  db: AppDatabase;
  bus: EventBus;
  logger: FastifyBaseLogger;
  concurrency?: number;
}): Worker<EventJobData> {
  const { bus, db, logger } = params;

  const mark = (outboxId: string, field: "completedAt" | "failedAt", context: object) =>
    db
      .update(eventOutbox)
      .set({ [field]: new Date() })
      .where(eq(eventOutbox.id, outboxId))
      .catch((error: unknown) => {
        // The job's outcome stays in the queue; the row is relayed again later, and the job id
        // keeps that from running the handler again while the job is kept.
        logger.warn({ err: error, ...context }, "Could not note the outcome in the outbox");
      });

  const worker = new Worker<EventJobData>(
    EVENT_QUEUE,
    async (job) => {
      const event: DomainEvent = {
        ...job.data.event,
        occurredAt: new Date(job.data.event.occurredAt),
      };

      const attempt = job.attemptsMade + 1;
      const lastAttempt = attempt >= (job.opts.attempts ?? 1);
      // The action that emitted the event is the cause; its line carries the action's id.
      const cause = event.actionId ?? event.id;
      const tries = job.opts.attempts ?? 1;
      const content = { name: job.name, event: event.name, attempt, of: tries };

      await runWithLogContext(
        // The logger lets what the handler writes log its lines; they point at the action that
        // caused the job.
        {
          task: "events.durable",
          campaignId: event.campaignId,
          userId: event.actorId,
          actorType: "job",
          cause,
          logger,
        },
        async () => {
          const started = Date.now();
          logEvent(LOG_EVENTS.job.started, content);
          try {
            await bus.handleDurable(event, job.name);
            logEvent(LOG_EVENTS.job.completed, { ...content, durationMs: Date.now() - started });
            appMetrics.events.duration.record(Date.now() - started, { handler: job.name, outcome: "completed" });
          } catch (error) {
            // Failed runs too, so a handler that slows down until it times out shows in the duration.
            appMetrics.events.duration.record(Date.now() - started, { handler: job.name, outcome: "failed" });
            logEvent(
              LOG_EVENTS.job.failed,
              { ...content, durationMs: Date.now() - started },
              { outcome: "failure", level: lastAttempt ? "error" : "warn", error },
            );
            throw error;
          }
        },
      );
    },
    { connection: params.connection, concurrency: params.concurrency ?? 5, maxStalledCount: STALLED_RUNS_AGAIN },
  );

  worker.on("completed", (job) => {
    appMetrics.events.runs.add(1, { handler: job.name, outcome: "completed" });
    void mark(job.data.outboxId, "completedAt", { task: "events.durable", handler: job.name });
  });

  worker.on("failed", (job, error) => {
    if (!job) {
      return;
    }

    const context = {
      task: "events.durable",
      eventName: job.data.event.name,
      eventId: job.data.event.id,
      handler: job.name,
      attempt: String(job.attemptsMade),
    };

    const gaveUp = job.attemptsMade >= (job.opts.attempts ?? 1);
    appMetrics.events.runs.add(1, { handler: job.name, outcome: gaveUp ? "failed" : "retried" });

    if (gaveUp) {
      reportError(logger, error, "Durable event handler gave up", context);
      void mark(job.data.outboxId, "failedAt", context);
    } else {
      logger.warn({ err: error, ...context }, "Durable event handler failed, will try again");
    }
  });

  // Connection problems; the worker reconnects on its own.
  worker.on("error", (error) => {
    logger.warn({ err: error, task: "events.durable" }, "Event worker error");
  });

  return worker;
}

/**
 * Observes the event queue (jobs by state) and the outbox backlog (open rows) for the metrics
 * export; returns the function that stops it.
 */
export function observeEventMetrics(db: AppDatabase, queue: Queue<EventJobData>): () => void {
  return observeGauges([appMetrics.events.queue, appMetrics.events.backlog], async (record) => {
    const counts = await queue.getJobCounts("waiting", "active", "delayed", "failed");
    for (const [state, count] of Object.entries(counts)) record(appMetrics.events.queue, count, { state });

    const [open] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(eventOutbox)
      .where(and(isNull(eventOutbox.completedAt), isNull(eventOutbox.failedAt)));
    record(appMetrics.events.backlog, open?.count ?? 0);
  });
}
