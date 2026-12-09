import { sql } from "drizzle-orm";
import { check, foreignKey, index, integer, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { baseColumns, uniqueActiveIndex } from "../../../../core/db/schemaHelpers.js";
import { assets } from "../../../assets/domain/entities/AssetsTable.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";

/** What kind of power a faction is. */
export const FACTION_TYPES = ["GUARD", "ORDER", "GUILD", "UNDERGROUND", "REALM", "LEAGUE"] as const;

/** How the faction stands in the game world (the asset's status is about the content, not this). */
export const FACTION_STATES = ["ACTIVE", "WEAKENED", "DISSOLVED"] as const;

/** Kinds of relationship between two factions (`FACTION_RELATIONSHIP` links, the same both ways). */
export const FACTION_RELATIONSHIP_KINDS = ["ALLIED", "TRADE_PARTNER", "NEUTRAL", "RIVAL", "HOSTILE"] as const;

/** A person's part in a faction (`MEMBER_OF` links, person → faction). */
export const FACTION_MEMBER_ROLES = ["MEMBER", "LEADER"] as const;

/** Upper bounds; the DTOs use the same values. */
export const FACTION_DESCRIPTION_MAX_LENGTH = 50_000;
export const FACTION_GOALS_MAX_LENGTH = 5_000;
export const FACTION_GM_NOTES_MAX_LENGTH = 20_000;
export const FACTION_SECRET_MAX_LENGTH = 20_000;
export const FACTION_EMBLEM_MAX_LENGTH = 500;
export const FACTION_MOTTO_MAX_LENGTH = 200;
export const FACTION_EPITHET_MAX_LENGTH = 160;
export const FACTION_APPROX_MEMBERS_MAX = 100_000_000;

export const factionTypeEnum = pgEnum("faction_type", FACTION_TYPES);
export const factionStateEnum = pgEnum("faction_state", FACTION_STATES);

/**
 * A faction of a campaign (guard, order, guild …), the content of an asset of type `FACTION` (name,
 * summary, status and tags belong to the asset). Players learn of a faction through a content share.
 * Its seat names a place's asset without a reference, so the place stays archivable; members and
 * leaders are `MEMBER_OF` links of persons, relationships to other factions `FACTION_RELATIONSHIP`
 * links. The composite foreign key keeps faction and asset in one campaign.
 */
export const factions = pgTable(
  "factions",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    assetId: uuid("asset_id").notNull(),
    type: factionTypeEnum("type").notNull().default("GUILD"),
    state: factionStateEnum("state").notNull().default("ACTIVE"),
    /** The asset of the place where the faction has its seat. */
    seatLocationAssetId: uuid("seat_location_asset_id"),
    /** The game master's estimate; the known members are the `MEMBER_OF` links. */
    approxMembers: integer("approx_members"),
    /** What players call the faction, shown with the name. */
    epithet: text("epithet"),
    /** Coat of arms or sign by which members are known; part of the player view. */
    emblem: text("emblem"),
    motto: text("motto"),
    /** Markdown; part of the player view. */
    goals: text("goals").notNull().default(""),
    /** Markdown; part of the player view. */
    description: text("description").notNull().default(""),
    /** Only for GMs and editors; never part of the player view. */
    gmNotes: text("gm_notes"),
    /** What players learn later; part of the player view once revealed. */
    secret: text("secret"),
    secretRevealedAt: timestamp("secret_revealed_at", { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: "factions_asset_campaign_fk",
      columns: [table.assetId, table.campaignId],
      foreignColumns: [assets.id, assets.campaignId],
    }).onDelete("restrict"),
    uniqueActiveIndex("factions_asset_active_unique_idx", [table.assetId], table.deletedAt),
    index("factions_campaign_idx").on(table.campaignId, table.id),
    index("factions_seat_idx").on(table.campaignId, table.seatLocationAssetId),
    check("factions_secret_revealed_check", sql`${table.secretRevealedAt} is null or ${table.secret} is not null`),
    check(
      "factions_approx_members_check",
      sql`${table.approxMembers} is null or ${table.approxMembers} between 0 and ${sql.raw(String(FACTION_APPROX_MEMBERS_MAX))}`,
    ),
    check(
      "factions_description_length_check",
      sql`char_length(${table.description}) <= ${sql.raw(String(FACTION_DESCRIPTION_MAX_LENGTH))}`,
    ),
    check(
      "factions_goals_length_check",
      sql`char_length(${table.goals}) <= ${sql.raw(String(FACTION_GOALS_MAX_LENGTH))}`,
    ),
    check(
      "factions_gm_notes_length_check",
      sql`${table.gmNotes} is null or char_length(${table.gmNotes}) between 1 and ${sql.raw(String(FACTION_GM_NOTES_MAX_LENGTH))}`,
    ),
    check(
      "factions_secret_length_check",
      sql`${table.secret} is null or char_length(${table.secret}) between 1 and ${sql.raw(String(FACTION_SECRET_MAX_LENGTH))}`,
    ),
    check(
      "factions_emblem_length_check",
      sql`${table.emblem} is null or char_length(${table.emblem}) between 1 and ${sql.raw(String(FACTION_EMBLEM_MAX_LENGTH))}`,
    ),
    check(
      "factions_motto_length_check",
      sql`${table.motto} is null or char_length(${table.motto}) between 1 and ${sql.raw(String(FACTION_MOTTO_MAX_LENGTH))}`,
    ),
    check(
      "factions_epithet_length_check",
      sql`${table.epithet} is null or char_length(${table.epithet}) between 1 and ${sql.raw(String(FACTION_EPITHET_MAX_LENGTH))}`,
    ),
  ],
);
