import { sql } from "drizzle-orm";
import { index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

/**
 * Events for durable handlers, written in the transaction of the event's action, so the handling
 * can't get lost when the process ends after the commit. Whoever reports an event (the app, later
 * the admin website through the same database) writes it without `handler`; the worker replaces
 * that row by one per durable handler it has registered, hands those to the job queue
 * (`relayedAt`), notes when the job finished (`completedAt`) or gave up (`failedAt`), and hands
 * rows again that stay open too long after a relay (Redis keeps no disk in the cluster, so a
 * restart loses its jobs). Finished rows are deleted after a while; the row is no truth of its own,
 * so it has no history and no soft delete.
 */
export const eventOutbox = pgTable(
  "event_outbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id").notNull(),
    /** Class name of the durable handler the job runs; null for the reported event itself. */
    handler: text("handler"),
    name: text("name").notNull(),
    campaignId: uuid("campaign_id"),
    actorId: uuid("actor_id"),
    /** The action that emitted the event, so the job names it as its `cause`. */
    actionId: uuid("action_id"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    payload: jsonb("payload").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    relayedAt: timestamp("relayed_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    failedAt: timestamp("failed_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("event_outbox_event_handler_unique_idx").on(table.eventId, table.handler),
    uniqueIndex("event_outbox_event_unique_idx")
      .on(table.eventId)
      .where(sql`${table.handler} is null`),
    index("event_outbox_open_idx")
      .on(table.createdAt)
      .where(sql`${table.completedAt} is null and ${table.failedAt} is null`),
  ],
);

export type EventOutboxRow = typeof eventOutbox.$inferSelect;
