import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";
import { users } from "../../../users/domain/entities/UsersTable.js";

export const CAMPAIGN_EXPORT_STATUSES = ["PENDING", "RUNNING", "READY", "FAILED"] as const;

export const campaignExportStatusEnum = pgEnum("campaign_export_status", CAMPAIGN_EXPORT_STATUSES);

/**
 * Exports of a campaign as a ZIP file: asked for by a game master or editor, built by the worker,
 * downloadable for a week, then deleted with their file. Job state, no content, so no history; the
 * file lies in storage under `storageKey` and counts toward no storage limit.
 */
export const campaignExports = pgTable(
  "campaign_exports",
  {
    id: uuid("id").defaultRandom().primaryKey().notNull(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    requestedBy: uuid("requested_by").references(() => users.id, { onDelete: "set null" }),
    includeMedia: boolean("include_media").notNull(),
    status: campaignExportStatusEnum("status").notNull().default("PENDING"),
    /** Steps done of all (every data file, then every media file). */
    progressDone: integer("progress_done").notNull().default(0),
    progressTotal: integer("progress_total").notNull().default(0),
    /** Records per data file and the number of media files, once it is built. */
    counts: jsonb("counts").$type<Record<string, number>>().notNull().default(sql`'{}'::jsonb`),
    fileName: varchar("file_name", { length: 200 }).notNull(),
    storageKey: varchar("storage_key", { length: 500 }),
    sizeBytes: bigint("size_bytes", { mode: "number" }),
    /** Why it failed, as a code the frontend explains (`stale`, `storage`, `unexpected`). */
    failure: varchar("failure", { length: 60 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
  },
  (table) => [
    index("campaign_exports_campaign_created_idx").on(table.campaignId, table.createdAt),
    index("campaign_exports_expires_idx").on(table.expiresAt),
    check("campaign_exports_progress_check", sql`${table.progressDone} >= 0 and ${table.progressDone} <= ${table.progressTotal}`),
    check(
      "campaign_exports_ready_check",
      sql`${table.status} <> 'READY' or (${table.storageKey} is not null and ${table.expiresAt} is not null)`,
    ),
  ],
);

export type CampaignExportRow = typeof campaignExports.$inferSelect;
