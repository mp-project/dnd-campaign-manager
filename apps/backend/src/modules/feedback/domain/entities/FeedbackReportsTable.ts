import { index, jsonb, pgEnum, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";
import { users } from "../../../users/domain/entities/UsersTable.js";

export const feedbackKinds = ["BUG", "FEEDBACK", "SUPPORT"] as const;
const feedbackStatuses = ["OPEN", "IN_PROGRESS", "DONE"] as const;

export const feedbackKindEnum = pgEnum("feedback_kind", feedbackKinds);
export const feedbackStatusEnum = pgEnum("feedback_status", feedbackStatuses);

/** One line of what the browser noted before the report: console output, errors, failed requests, pages opened. */
type FeedbackLogEntry = { at: string; level: "debug" | "info" | "warn" | "error"; message: string };

/** What the browser says about itself; shown to the team as it is. */
type FeedbackClient = {
  release: string;
  userAgent: string;
  viewport: string;
  language: string;
};

/**
 * Reports of accounts to the Questaria team: a bug, feedback or a question. Written here, read and
 * worked on only in the admin website (`status`, answers as team letters). No content, so no
 * history. Log and screenshot go after a while, the report itself later (`FeedbackCleanup`).
 */
export const feedbackReports = pgTable(
  "feedback_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: feedbackKindEnum("kind").notNull(),
    status: feedbackStatusEnum("status").notNull().default("OPEN"),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The campaign it was sent from, if the account belongs to it. */
    campaignId: uuid("campaign_id").references(() => campaigns.id, { onDelete: "set null" }),
    message: text("message").notNull(),
    /** Path of the page it was sent from, without query and fragment. */
    page: varchar("page", { length: 500 }).notNull(),
    client: jsonb("client").$type<FeedbackClient>().notNull(),
    /** Null: not sent along, or removed by the cleanup. */
    log: jsonb("log").$type<FeedbackLogEntry[]>(),
    /** The picture of the page in the storage (`feedback/…`); null like `log`. */
    screenshotKey: varchar("screenshot_key", { length: 200 }),
    createdAt: timestamp("created_at", { withTimezone: true, precision: 3 }).notNull().defaultNow(),
    /** Set with `DONE`, by the admin website. */
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedBy: uuid("resolved_by").references(() => users.id, { onDelete: "set null" }),
  },
  (table) => [
    index("feedback_reports_status_idx").on(table.status, table.createdAt.desc()),
    index("feedback_reports_user_idx").on(table.userId),
    index("feedback_reports_created_idx").on(table.createdAt),
  ],
);
