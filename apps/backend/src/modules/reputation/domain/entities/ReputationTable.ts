import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, index, integer, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";

import { baseColumns, uniqueActiveIndex } from "../../../../core/db/schemaHelpers.js";
import { assets } from "../../../assets/domain/entities/AssetsTable.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";

/** Lowest and highest points of an account; changes beyond are cut off there. */
export const REPUTATION_POINTS_MIN = -100;
export const REPUTATION_POINTS_MAX = 100;

/** Where a change came from: the value set when the account was opened, or the game master by hand. */
export const REPUTATION_SOURCES = ["START", "MANUAL"] as const;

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
  },
  (table) => [
    foreignKey({
      name: "reputation_entries_reverses_fk",
      columns: [table.reversesEntryId],
      foreignColumns: [table.id],
    }).onDelete("restrict"),
    uniqueActiveIndex("reputation_entries_reverses_unique_idx", [table.reversesEntryId], table.deletedAt),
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
  ],
);
