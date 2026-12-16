import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { assets } from "../../../assets/domain/entities/AssetsTable.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";
import { users } from "../../../users/domain/entities/UsersTable.js";
import type { ImportOptions, ImportPreview, ImportResult } from "../CampaignImport.js";

/**
 * `UPLOADING` while the parts arrive, `CHECKING` while the worker reads the file, `CHECKED` with a
 * preview waiting for a decision, `APPLYING` while the worker writes, then `DONE` or `FAILED`.
 */
export const CAMPAIGN_IMPORT_STATUSES = ["UPLOADING", "CHECKING", "CHECKED", "APPLYING", "DONE", "FAILED"] as const;

export const campaignImportStatusEnum = pgEnum("campaign_import_status", CAMPAIGN_IMPORT_STATUSES);

/** `content_type` of an import that builds a new campaign from a whole export. */
export const CAMPAIGN_IMPORT_TYPE = "campaign";

/** `content_type` of an import of every kind a file holds into an existing campaign. */
export const MIXED_IMPORT_TYPE = "content";

/**
 * `content_type` of the official package a new campaign takes over: the global rule content fitting
 * its ruleset, copied in by the worker. No file: the worker reads the global content itself.
 */
export const OFFICIAL_IMPORT_TYPE = "official";

/**
 * `content_type` of adopting a marketplace content package into a campaign: every kind the
 * package holds, rule content included. Its file is the package version's and stays.
 */
export const PACKAGE_IMPORT_TYPE = "package";

/**
 * Imports of one kind of content into a campaign: the file is uploaded in parts, checked by the
 * worker (a preview per entry), and after the decision written by the worker through the modules'
 * use cases, each entry its own action with its own history. Job state, no history; the file is
 * deleted once the import is done, the row a week later.
 *
 * An import of a whole campaign (`content_type` `campaign`) belongs to the account that uploads it:
 * it has no campaign until it is confirmed, which creates the campaign it then fills.
 */
export const campaignImports = pgTable(
  "campaign_imports",
  {
    id: uuid("id").defaultRandom().primaryKey().notNull(),
    /** The campaign it brings content into; for a whole campaign the one it built, once confirmed. */
    campaignId: uuid("campaign_id").references(() => campaigns.id, { onDelete: "restrict" }),
    requestedBy: uuid("requested_by").references(() => users.id, { onDelete: "set null" }),
    /** The data file the import takes its entries from (`locations`, `npcs` …). */
    contentType: varchar("content_type", { length: 60 }).notNull(),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 100 }).notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    partSizeBytes: integer("part_size_bytes").notNull(),
    storageKey: varchar("storage_key", { length: 500 }).notNull(),
    /**
     * The marketplace package version adopted (no foreign key: the marketplace sits above this
     * module). Its file belongs to the version and is never deleted with the import.
     */
    packageVersionId: uuid("package_version_id"),
    /** The storage's multipart upload while parts arrive; null once joined. */
    storageUploadId: varchar("storage_upload_id", { length: 500 }),
    status: campaignImportStatusEnum("status").notNull().default("UPLOADING"),
    progressDone: integer("progress_done").notNull().default(0),
    progressTotal: integer("progress_total").notNull().default(0),
    preview: jsonb("preview").$type<ImportPreview>(),
    options: jsonb("options").$type<ImportOptions>(),
    result: jsonb("result").$type<ImportResult>(),
    /** Why it failed, as a code the frontend explains (`format`, `version`, `empty`, `ids`, `tooLarge`, `storage`, `unexpected`, `stale`, `interrupted`). */
    failure: varchar("failure", { length: 60 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    /**
     * When the worker began writing a confirmed import, set once (atomically): a job run again
     * (a worker that died, a deployment) finds it set and fails the import as `interrupted`
     * instead of writing every entry a second time.
     */
    writeStartedAt: timestamp("write_started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    /** An unfinished upload or an undecided preview is dropped after a day, a finished import after a week. */
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("campaign_imports_campaign_created_idx").on(table.campaignId, table.createdAt),
    index("campaign_imports_expires_idx").on(table.expiresAt),
    index("campaign_imports_requested_created_idx").on(table.requestedBy, table.createdAt),
    check("campaign_imports_campaign_check", sql`${table.campaignId} is not null or ${table.contentType} = 'campaign'`),
    check("campaign_imports_progress_check", sql`${table.progressDone} >= 0 and ${table.progressDone} <= ${table.progressTotal}`),
    check("campaign_imports_size_check", sql`${table.sizeBytes} > 0 and ${table.partSizeBytes} > 0`),
  ],
);

export type CampaignImportRow = typeof campaignImports.$inferSelect;

/**
 * Where imported content came from: the asset id it had in the file (for content imported a second
 * time, its first origin). An import finds what it brought before by it, a later export carries it
 * along. Written by the import, gone with the asset.
 */
export const assetOrigins = pgTable(
  "asset_origins",
  {
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    originAssetId: uuid("origin_asset_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.assetId] }),
    index("asset_origins_campaign_origin_idx").on(table.campaignId, table.originAssetId),
  ],
);

