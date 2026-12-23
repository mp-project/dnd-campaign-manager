import { sql } from "drizzle-orm";
import { index, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";
import { users } from "../../../users/domain/entities/UsersTable.js";

/**
 * What a letter is about. Only kinds with a source today. `ADMIN_MESSAGE` is written by the admin
 * website (subject and text as `params`, from the "Questaria-Team").
 */
export const notificationKinds = [
  "CAMPAIGN_INVITATION",
  "CAMPAIGN_DELETED",
  "SESSION_INVITATION",
  "SESSION_RESCHEDULED",
  "SESSION_CANCELLED",
  "SESSION_REMINDER",
  "MARKETPLACE_APPROVED",
  "MARKETPLACE_REJECTED",
  "MARKETPLACE_LOCKED",
  "MARKETPLACE_REPORT_RECEIVED",
  "MARKETPLACE_REPORT_DECIDED",
  "CONTENT_UPDATE",
  "ADMIN_MESSAGE",
] as const;

export const notificationKindEnum = pgEnum("notification_kind", notificationKinds);

/**
 * Letters to one account. They belong to their recipient and are no content, so they have no
 * history: reading, archiving and deleting change the row itself. The text is a message key with
 * parameters, shown in the reader's language; what the letter is about (`subjectId`, by `kind`) is
 * looked up live, so a letter never shows a stale state of it.
 */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    campaignId: uuid("campaign_id").references(() => campaigns.id, { onDelete: "cascade" }),
    kind: notificationKindEnum("kind").notNull(),
    messageKey: text("message_key").notNull(),
    params: jsonb("params")
      .$type<Record<string, string | number | boolean | null>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    subjectId: uuid("subject_id"),
    /** The event the letter came from: handling it twice gives one letter. */
    sourceEventId: uuid("source_event_id").notNull(),
    // Milliseconds, like the paging cursor: finer times would hide letters of the same millisecond.
    createdAt: timestamp("created_at", { withTimezone: true, precision: 3 }).notNull().defaultNow(),
    readAt: timestamp("read_at", { withTimezone: true }),
    /**
     * When a letter written inside another action (`writeLetters`) was announced (realtime, push,
     * mail) by its durable handler; claimed once, so a repeated job sends nothing twice.
     */
    announcedAt: timestamp("announced_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("notifications_user_source_event_unique_idx").on(table.userId, table.sourceEventId),
    index("notifications_user_created_idx").on(table.userId, table.createdAt.desc(), table.id.desc()),
    index("notifications_user_unread_idx")
      .on(table.userId)
      .where(sql`${table.readAt} is null and ${table.archivedAt} is null`),
  ],
);

export type NotificationRow = typeof notifications.$inferSelect;
export type NotificationKind = (typeof notificationKinds)[number];
