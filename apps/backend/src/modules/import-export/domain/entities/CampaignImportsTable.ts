import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { assets } from "../../../assets/domain/entities/AssetsTable.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";
import { rulesets } from "../../../ruleset/domain/entities/RulesetTable.js";
import { users } from "../../../users/domain/entities/UsersTable.js";
import type { ImportOptions, ImportPreview, ImportResult, ImportResultEntry } from "../CampaignImport.js";

/** A marketplace package version waiting to be imported after another import of the campaign. */
export type QueuedPackageImport = {
  packageId: string;
  packageVersionId: string;
  storageKey: string;
  sizeBytes: number;
  fileName: string;
};

/**
 * `UPLOADING` while the parts arrive, `CHECKING` while the worker reads the file, `CHECKED` with a
 * preview waiting for a decision, `APPLYING` while the worker writes, then `DONE` or `FAILED`.
 * `PAUSED`: the write was cut off more often than it starts again by itself; it waits for the
 * person to go on (from where it stopped) or to drop it.
 */
export const CAMPAIGN_IMPORT_STATUSES = ["UPLOADING", "CHECKING", "CHECKED", "APPLYING", "DONE", "FAILED", "PAUSED"] as const;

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
 * package holds, rule content included. Its file is the package version's and stays. Without a
 * package it takes over the official content of the campaign's ruleset (`isOfficialPackage`).
 */
export const PACKAGE_IMPORT_TYPE = "package";

/**
 * `content_type` of an update of content a campaign took over (the official package or a
 * marketplace package): the new version's file, every kind of content it holds, matched to the
 * campaign's copies by origin. Its file belongs to the version and stays.
 */
export const UPDATE_IMPORT_TYPE = "update";

/**
 * `content_type` of a dataset brought into official content (a ruleset's workbench, the official
 * library) by an administrator: imported again and again like `content:import`, entries known by
 * their ids only, content changed here kept unless overwriting is chosen.
 */
export const DATASET_IMPORT_TYPE = "dataset";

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
    /** The marketplace package of `package_version_id` (no foreign key, like the version). */
    packageId: uuid("package_id"),
    /** The official release the import reads (the official package, or an update to it); its file stays. */
    officialReleaseId: uuid("official_release_id").references((): AnyPgColumn => officialReleases.id, { onDelete: "set null" }),
    /** Only this kind of the official content, with what it names; null for all of it. */
    onlyKind: varchar("only_kind", { length: 60 }),
    /** Only these pieces of the official content (by their official id), with what they name; null for all of it. */
    onlyAssetIds: uuid("only_asset_ids").array(),
    /**
     * Started by the app rather than a person's choice (packages chosen when the campaign was
     * created): confirmed right after its check with nothing doubled, while the campaign stays
     * read-only `IMPORTING`.
     */
    autoConfirm: boolean("auto_confirm").notNull().default(false),
    /** Marketplace package versions to import after this one, one after another (see `autoConfirm`). */
    followUps: jsonb("follow_ups").$type<QueuedPackageImport[]>().notNull().default(sql`'[]'::jsonb`),
    /** For an update: what the campaign took over and is brought to the new version. */
    updateInstallId: uuid("update_install_id").references((): AnyPgColumn => contentInstalls.id, { onDelete: "set null" }),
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
    /** When the worker first began writing a confirmed import. */
    writeStartedAt: timestamp("write_started_at", { withTimezone: true }),
    /**
     * How often a worker began writing it: a run cut off (a worker that died, a deployment) is
     * followed by another that goes on from the journal, until the limit pauses it.
     */
    writeRuns: integer("write_runs").notNull().default(0),
    /** Renewed while a worker writes; one that stays old means the write was cut off. */
    heartbeatAt: timestamp("heartbeat_at", { withTimezone: true }),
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
 * What a write already did, noted as it goes, so a run following one that was cut off goes on
 * instead of writing anything twice: per data file an entry's key (`ENTRY`, with where its content
 * is now and its result), a row a part wrote (`ROW`, its row id here), a stored media file
 * (`MEDIA`, the export's file id → the media file here). Gone with the import.
 */
export const campaignImportJournal = pgTable(
  "campaign_import_journal",
  {
    importId: uuid("import_id")
      .notNull()
      .references(() => campaignImports.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 10 }).$type<"ENTRY" | "ROW" | "MEDIA">().notNull(),
    file: varchar("file", { length: 60 }).notNull(),
    /** The entry's key, the row id of the part's record, or the export's media file id. */
    key: varchar("key", { length: 255 }).notNull(),
    assetId: uuid("asset_id"),
    /** The row written here (an entry's row, a part's row) or the stored media file. */
    targetId: uuid("target_id"),
    /** An entry's result as the import reports it; for a part written through, its counts. */
    result: jsonb("result").$type<ImportResultEntry | { written: number; skipped: number; failed: number }>(),
    /** An entry created whose tags and pictures are still to come (false until they are there). */
    complete: boolean("complete").notNull().default(true),
    /** An entry naming content written later, to be written again once that is there. */
    later: boolean("later").notNull().default(false),
  },
  (table) => [primaryKey({ columns: [table.importId, table.kind, table.file, table.key] })],
);

export type CampaignImportJournalRow = typeof campaignImportJournal.$inferSelect;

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
    /** The package (official or marketplace) the copy belongs to, for its updates; null for plain imports. */
    installId: uuid("install_id").references((): AnyPgColumn => contentInstalls.id, { onDelete: "set null" }),
    /**
     * The newest entry of the copy's history when the package wrote it last: later entries are
     * changes made in the campaign.
     */
    syncedSeq: bigint("synced_seq", { mode: "number" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.assetId] }),
    index("asset_origins_campaign_origin_idx").on(table.campaignId, table.originAssetId),
    index("asset_origins_install_idx").on(table.installId),
  ],
);

export type AssetOriginRow = typeof assetOrigins.$inferSelect;

/** `BUILDING` while the file is written, then `READY` (new campaigns and updates take it) or `FAILED`. */
const OFFICIAL_RELEASE_STATUSES = ["BUILDING", "READY", "FAILED"] as const;

export const officialReleaseStatusEnum = pgEnum("official_release_status", OFFICIAL_RELEASE_STATUSES);

/**
 * Versions of the official package of a ruleset, released by maintainers: a frozen file in the
 * export format of the global rule content fitting the ruleset. New campaigns take the newest
 * ready one (without any, the content as it is now); campaigns holding an older one are offered
 * the update. Untracked job state; the file stays as long as the row.
 */
export const officialReleases = pgTable(
  "official_releases",
  {
    id: uuid("id").defaultRandom().primaryKey().notNull(),
    rulesetId: uuid("ruleset_id")
      .notNull()
      .references(() => rulesets.id, { onDelete: "cascade" }),
    label: varchar("label", { length: 20 }).notNull(),
    /** What changed, for the game masters offered the update. */
    note: text("note"),
    status: officialReleaseStatusEnum("status").notNull().default("BUILDING"),
    storageKey: varchar("storage_key", { length: 500 }),
    sizeBytes: bigint("size_bytes", { mode: "number" }),
    counts: jsonb("counts").$type<Record<string, number>>(),
    failure: varchar("failure", { length: 60 }),
    releasedBy: uuid("released_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    readyAt: timestamp("ready_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("official_releases_ruleset_label_idx").on(table.rulesetId, table.label),
    index("official_releases_ruleset_ready_idx").on(table.rulesetId, table.readyAt),
  ],
);

export type OfficialReleaseRow = typeof officialReleases.$inferSelect;

/** Where a campaign's copies came from: the official package of a ruleset or a marketplace package. */
export const CONTENT_SOURCE_KINDS = ["OFFICIAL", "PACKAGE"] as const;

export const contentSourceKindEnum = pgEnum("content_source_kind", CONTENT_SOURCE_KINDS);

/**
 * A package a campaign took over and the version it holds now: written when the import of the
 * official package or of a marketplace package is done, moved on by each update. Its copies name
 * it in `asset_origins.install_id`. Untracked bookkeeping, gone with the campaign.
 */
export const contentInstalls = pgTable(
  "content_installs",
  {
    id: uuid("id").defaultRandom().primaryKey().notNull(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    sourceKind: contentSourceKindEnum("source_kind").notNull(),
    /** The ruleset (official) or the marketplace package (no foreign key: the marketplace sits above). */
    sourceId: uuid("source_id").notNull(),
    /** The official release or package version; null for official content copied before any release. */
    versionId: uuid("version_id"),
    installedAt: timestamp("installed_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("content_installs_campaign_source_idx").on(table.campaignId, table.sourceKind, table.sourceId),
    index("content_installs_source_idx").on(table.sourceKind, table.sourceId),
  ],
);

export type ContentInstallRow = typeof contentInstalls.$inferSelect;

/** Whether a `package` import takes over official content: of a release, or (no file) as it is now. */
export function isOfficialPackage(row: Pick<CampaignImportRow, "contentType" | "packageId" | "officialReleaseId" | "storageKey">): boolean {
  return row.contentType === PACKAGE_IMPORT_TYPE && !row.packageId && (row.officialReleaseId !== null || row.storageKey === "");
}
