import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, index, integer, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";

import { baseColumns, uniqueActiveIndex } from "../../../../core/db/schemaHelpers.js";
import { assets } from "../../../assets/domain/entities/AssetsTable.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";

/** Lowest and highest points of an account; changes beyond are cut off there. */
export const REPUTATION_POINTS_MIN = -100;
export const REPUTATION_POINTS_MAX = 100;

/**
 * Where a change came from: the value set when the account was opened, the game master by hand, or
 * a share of a change at a faction or district below this place (`SHARE`, naming it in `causedByEntryId`),
 * or content of the campaign that books it (`QUEST`: a quest reaching an outcome, naming the quest's
 * asset in `sourceAssetId` and which outcome of which run in `sourceKey`; `ENCOUNTER`: an encounter
 * resolved with a victory or defeat, `sourceKey` the outcome).
 */
export const REPUTATION_SOURCES = ["START", "MANUAL", "SHARE", "QUEST", "ENCOUNTER"] as const;

/** Sources that are content of the campaign booking through `applySource`. */
export const REPUTATION_CONTENT_SOURCES = ["QUEST", "ENCOUNTER"] as const;

export const REPUTATION_NOTE_MAX_LENGTH = 500;

export const reputationSourceEnum = pgEnum("reputation_source", REPUTATION_SOURCES);

/**
 * The group's reputation with one faction, person or region (world or region place) of a campaign:
 * one account per subject. Its points are not stored here; they are the `pointsAfter` of its newest
 * entry (0 without one), so the account row only changes when it is opened.
 */
export const reputationAccounts = pgTable(
  "reputation_accounts",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    /** The asset of the faction, person or place the group has the reputation with. */
    subjectAssetId: uuid("subject_asset_id").notNull(),
  },
  (table) => [
    foreignKey({
      name: "reputation_accounts_subject_campaign_fk",
      columns: [table.subjectAssetId, table.campaignId],
      foreignColumns: [assets.id, assets.campaignId],
    }).onDelete("restrict"),
    uniqueActiveIndex("reputation_accounts_subject_active_unique_idx", [table.subjectAssetId], table.deletedAt),
    index("reputation_accounts_campaign_idx").on(table.campaignId, table.id),
  ],
);

/**
 * One change of an account, never changed afterwards: taking it back is a new entry naming it in
 * `reversesEntryId`. `delta` is what actually changed (cut off at the limits), `pointsAfter` the
 * account's points after it; `sequence` orders the entries of an account in the order they were
 * written under the account's lock.
 */
export const reputationEntries = pgTable(
  "reputation_entries",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    accountId: uuid("account_id")
      .notNull()
      .references(() => reputationAccounts.id, { onDelete: "restrict" }),
    /** The account's subject, so the entry's history hangs off the subject's asset like the account's. */
    subjectAssetId: uuid("subject_asset_id").notNull(),
    sequence: bigint("sequence", { mode: "number" }).generatedAlwaysAsIdentity().notNull(),
    delta: integer("delta").notNull(),
    pointsAfter: integer("points_after").notNull(),
    source: reputationSourceEnum("source").notNull(),
    note: text("note"),
    /** The entry this one takes back (at most once, see the unique index). */
    reversesEntryId: uuid("reverses_entry_id"),
    /** For a share: the change at the faction or district it followed. */
    causedByEntryId: uuid("caused_by_entry_id"),
    /** For a change booked by content (`QUEST`, `ENCOUNTER`): its asset. No foreign key; the name is looked up live. */
    sourceAssetId: uuid("source_asset_id"),
    /** What of the content booked it (a quest: `<run>:<outcome>`), so it is booked once. */
    sourceKey: text("source_key"),
  },
  (table) => [
    foreignKey({
      name: "reputation_entries_reverses_fk",
      columns: [table.reversesEntryId],
      foreignColumns: [table.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "reputation_entries_caused_by_fk",
      columns: [table.causedByEntryId],
      foreignColumns: [table.id],
    }).onDelete("restrict"),
    uniqueActiveIndex("reputation_entries_reverses_unique_idx", [table.reversesEntryId], table.deletedAt),
    index("reputation_entries_caused_by_idx").on(table.causedByEntryId),
    index("reputation_entries_source_idx").on(table.sourceAssetId, table.sourceKey),
    index("reputation_entries_account_idx").on(table.accountId, table.sequence),
    index("reputation_entries_campaign_idx").on(table.campaignId, table.sequence),
    check(
      "reputation_entries_points_check",
      sql`${table.pointsAfter} between ${sql.raw(String(REPUTATION_POINTS_MIN))} and ${sql.raw(String(REPUTATION_POINTS_MAX))}`,
    ),
    check(
      "reputation_entries_delta_check",
      sql`${table.delta} between ${sql.raw(String(REPUTATION_POINTS_MIN - REPUTATION_POINTS_MAX))} and ${sql.raw(String(REPUTATION_POINTS_MAX - REPUTATION_POINTS_MIN))}`,
    ),
    check(
      "reputation_entries_note_check",
      sql`(${table.source} <> 'MANUAL' or ${table.reversesEntryId} is not null or ${table.note} is not null) and (${table.note} is null or char_length(${table.note}) between 1 and ${sql.raw(String(REPUTATION_NOTE_MAX_LENGTH))})`,
    ),
    // Compared as text: a check may not use an enum value added in the same migration.
    check(
      "reputation_entries_share_check",
      sql`(${table.source}::text = 'SHARE') = (${table.causedByEntryId} is not null)`,
    ),
    check(
      "reputation_entries_source_check",
      sql`(${table.source}::text in ('QUEST', 'ENCOUNTER')) = (${table.sourceAssetId} is not null and ${table.sourceKey} is not null)`,
    ),
  ],
);
