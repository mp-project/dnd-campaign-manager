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
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import type { ContentLicense, ContentLicenseCount } from "../../../../core/content/license.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";
import { users } from "../../../users/domain/entities/UsersTable.js";
import type { PackageOverview } from "../../../import-export/service/PackagePreviews.js";
import type { PackageContents } from "../../../import-export/service/PackageSnapshots.js";

/** A content package brings content into a campaign; a campaign package starts a new campaign. */
export const PACKAGE_KINDS = ["CONTENT", "CAMPAIGN"] as const;

export const marketplacePackageKindEnum = pgEnum("marketplace_package_kind", PACKAGE_KINDS);

/**
 * `PUBLIC` packages go through review and others find them; `PRIVATE` ones are the author's
 * library: no review, nobody else sees or adopts them.
 */
export const PACKAGE_VISIBILITIES = ["PUBLIC", "PRIVATE"] as const;

export const marketplacePackageVisibilityEnum = pgEnum("marketplace_package_visibility", PACKAGE_VISIBILITIES);

/**
 * `BUILDING` while the worker writes its file, `IN_REVIEW` until a maintainer decides, then
 * `APPROVED` (others may adopt it) or `REJECTED` (with a reason for the author); `FAILED` when the
 * file couldn't be built.
 */
export const PACKAGE_VERSION_STATUSES = ["BUILDING", "IN_REVIEW", "APPROVED", "REJECTED", "FAILED"] as const;

export const marketplaceVersionStatusEnum = pgEnum("marketplace_version_status", PACKAGE_VERSION_STATUSES);

/** Why somebody reports a package. */
export const PACKAGE_REPORT_REASONS = ["COPYRIGHT", "OFFENSIVE", "SPAM", "BROKEN", "OTHER"] as const;

export const marketplaceReportReasonEnum = pgEnum("marketplace_report_reason", PACKAGE_REPORT_REASONS);

/** What a reviewer decided about a report: nothing to do, or a measure against the package. */
const PACKAGE_REPORT_DECISIONS = ["NO_ACTION", "ACTION_TAKEN"] as const;
export const marketplaceReportDecisionEnum = pgEnum("marketplace_report_decision", PACKAGE_REPORT_DECISIONS);

/**
 * A package of the marketplace: what others find and adopt. Its listing (title, texts, language,
 * tags, edition) is the one of its newest approved version, copied here when a version is
 * approved, so browsing reads one row; versions under review never change it. Untracked: the
 * versions are the record, decisions are logged.
 */
export const marketplacePackages = pgTable(
  "marketplace_packages",
  {
    id: uuid("id").defaultRandom().primaryKey().notNull(),
    kind: marketplacePackageKindEnum("kind").notNull(),
    visibility: marketplacePackageVisibilityEnum("visibility").notNull().default("PUBLIC"),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The campaign its versions were built from; kept after the campaign is gone (null). */
    sourceCampaignId: uuid("source_campaign_id").references(() => campaigns.id, { onDelete: "set null" }),
    /** The version others adopt (newest approved); null while none is approved. */
    listedVersionId: uuid("listed_version_id"),
    title: varchar("title", { length: 120 }).notNull(),
    summary: varchar("summary", { length: 200 }).notNull(),
    language: varchar("language", { length: 12 }).notNull(),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    editionYear: integer("edition_year"),
    adoptionCount: integer("adoption_count").notNull().default(0),
    /** Marked as official by the administrators; packages of an official workbench always are. */
    official: boolean("official").notNull().default(false),
    /**
     * Built from an official workbench: its versions skip review, every administrator keeps it, and
     * it counts towards nobody's limit.
     */
    fromWorkbench: boolean("from_workbench").notNull().default(false),
    /** An official content package new campaigns may take along when they are created (set by administrators). */
    offeredOnCreate: boolean("offered_on_create").notNull().default(false),
    /** Locked by a maintainer: hidden from everybody but its author, until unlocked. */
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    lockReason: text("lock_reason"),
    /**
     * Taken back by its author (before packages were deleted instead): hidden, counting towards no
     * limit; a new version brings it back. Nothing sets it any more.
     */
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** When its listed version was approved ("updated"). */
    listedAt: timestamp("listed_at", { withTimezone: true }),
  },
  (table) => [
    index("marketplace_packages_author_idx").on(table.authorId, table.createdAt),
    index("marketplace_packages_listed_idx").on(table.listedAt),
    check("marketplace_packages_adoptions_check", sql`${table.adoptionCount} >= 0`),
  ],
);

/**
 * A frozen copy of the cover of one piece of content a version holds; `translations` names it in the
 * languages its content is translated into.
 */
export type PackagePicture = { assetId: string; file: string; name: string; key: string; translations?: Partial<Record<string, string>> };

/** A version's texts in a language other than its own; missing ones are the original's. */
type PackageTranslation = { title: string; summary: string; description: string };

/** A version's texts by language (`de`, `en`), never in the version's own language. */
export type PackageTranslations = Partial<Record<string, PackageTranslation>>;

/**
 * One version of a package: its listing and the frozen file in the export format, built by the
 * worker from the campaign when it is submitted (later changes in the campaign don't touch it).
 */
export const marketplacePackageVersions = pgTable(
  "marketplace_package_versions",
  {
    id: uuid("id").defaultRandom().primaryKey().notNull(),
    packageId: uuid("package_id")
      .notNull()
      .references(() => marketplacePackages.id, { onDelete: "cascade" }),
    /** The author's name for it (`1.0`, `1.1`), unique per package. */
    label: varchar("label", { length: 20 }).notNull(),
    changelog: text("changelog"),
    title: varchar("title", { length: 120 }).notNull(),
    summary: varchar("summary", { length: 200 }).notNull(),
    /** Markdown; rendered when read. */
    description: text("description").notNull().default(""),
    language: varchar("language", { length: 12 }).notNull(),
    /** Title, summary and description in further languages; the package is found under each of them. */
    translations: jsonb("translations").$type<PackageTranslations>().notNull().default({}),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    /** The content chosen (content packages); what it names comes along when the file is built. */
    assetIds: uuid("asset_ids").array().notNull().default(sql`'{}'::uuid[]`),
    sourceCampaignId: uuid("source_campaign_id").references(() => campaigns.id, { onDelete: "set null" }),
    rulesetCode: varchar("ruleset_code", { length: 100 }),
    editionYear: integer("edition_year"),
    status: marketplaceVersionStatusEnum("status").notNull().default("BUILDING"),
    storageKey: varchar("storage_key", { length: 500 }),
    /**
     * Where the cover is copied from when the file is built: the display variant of a picture of the
     * campaign, or the cover of the version before. Null: no cover.
     */
    coverSourceKey: varchar("cover_source_key", { length: 500 }),
    /** The version's own frozen copy of its cover (WebP), so later changes in the campaign don't reach it. */
    coverKey: varchar("cover_key", { length: 500 }),
    sizeBytes: bigint("size_bytes", { mode: "number" }),
    /** Records per data file of the built file. */
    counts: jsonb("counts").$type<Record<string, number>>(),
    /** The author's licence for what states none of its own; null for library entries and older versions. */
    license: jsonb("license").$type<ContentLicense>(),
    /** The licences of the content in the built file; null before built and in older versions. */
    licenses: jsonb("licenses").$type<ContentLicenseCount[]>(),
    /** What it holds per kind, with names, for its page. */
    contents: jsonb("contents").$type<PackageContents>(),
    /** What the content adds up to (challenge and level range, quests, the plot's size); null before built and in older versions. */
    overview: jsonb("overview").$type<PackageOverview>(),
    /** Content whose pictures come first on its page, in this order (the author's choice). */
    pictureOrder: uuid("picture_order").array().notNull().default(sql`'{}'::uuid[]`),
    /** Frozen copies (WebP) of the covers of what it holds, in the order shown on its page. */
    pictures: jsonb("pictures").$type<PackagePicture[]>(),
    /** Why building failed (`campaignGone`, `storage`, `unexpected`). */
    failure: varchar("failure", { length: 60 }),
    submittedBy: uuid("submitted_by").references(() => users.id, { onDelete: "set null" }),
    /**
     * Library entries: the newest history entry of the content going along when it was submitted,
     * so a later change in the library is noticed (`copyFromLibrary` builds a new version then).
     */
    sourceSequence: bigint("source_sequence", { mode: "number" }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    /**
     * When the submitter confirmed holding the rights to everything in a public version and that it
     * breaks neither the law nor the terms of use; null for library entries and older versions.
     */
    rightsConfirmedAt: timestamp("rights_confirmed_at", { withTimezone: true }),
    builtAt: timestamp("built_at", { withTimezone: true }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    /** The reason the author reads (rejection, revoked approval). */
    reviewReason: text("review_reason"),
    /** The reviewers' own note; never shown to the author. */
    reviewNote: text("review_note"),
  },
  (table) => [
    uniqueIndex("marketplace_package_versions_label_idx").on(table.packageId, table.label),
    index("marketplace_package_versions_status_idx").on(table.status, table.submittedAt),
  ],
);

/**
 * A report of a package by an account (once per account and package), for the reviewers. Kept
 * for the retention the DSA asks (one year without a measure, to the end of the third year after a
 * measure; `marketplace.reports.retention`), also when the package or the reporter's account is
 * deleted: then `packageId` or `reporterId` becomes null and `packageTitle` still names it.
 */
export const marketplaceReports = pgTable(
  "marketplace_reports",
  {
    id: uuid("id").defaultRandom().primaryKey().notNull(),
    packageId: uuid("package_id").references(() => marketplacePackages.id, { onDelete: "set null" }),
    /** The package's title when it was reported. */
    packageTitle: varchar("package_title", { length: 120 }).notNull(),
    reporterId: uuid("reporter_id").references(() => users.id, { onDelete: "set null" }),
    reason: marketplaceReportReasonEnum("reason").notNull(),
    text: varchar("text", { length: 1000 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** Decided by a reviewer, written by the admin website together with `decision`. */
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    /** Null for reports decided before decisions were recorded; they count as `NO_ACTION`. */
    decision: marketplaceReportDecisionEnum("decision"),
  },
  (table) => [
    uniqueIndex("marketplace_reports_reporter_idx").on(table.packageId, table.reporterId),
    index("marketplace_reports_open_idx").on(table.resolvedAt, table.createdAt),
    index("marketplace_reports_reporter_user_idx").on(table.reporterId),
  ],
);

/** Accounts that adopted a package (counted once each, whichever version and however often). */
export const marketplaceAdoptions = pgTable(
  "marketplace_adoptions",
  {
    packageId: uuid("package_id")
      .notNull()
      .references(() => marketplacePackages.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    versionId: uuid("version_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.packageId, table.userId] })],
);

export type MarketplacePackageRow = typeof marketplacePackages.$inferSelect;
export type MarketplacePackageVersionRow = typeof marketplacePackageVersions.$inferSelect;
export type MarketplaceReportRow = typeof marketplaceReports.$inferSelect;
