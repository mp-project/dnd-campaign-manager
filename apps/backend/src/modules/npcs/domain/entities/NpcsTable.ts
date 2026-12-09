import { sql } from "drizzle-orm";
import { check, foreignKey, index, integer, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { baseColumns, uniqueActiveIndex } from "../../../../core/db/schemaHelpers.js";
import { assets } from "../../../assets/domain/entities/AssetsTable.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";

/** What part a person plays for the group; `roleLabel` names it more closely. */
export const NPC_ROLES = ["ALLY", "AUTHORITY", "SCHOLAR", "MERCHANT", "MENTOR", "CRIMINAL", "NEUTRAL"] as const;

/** How the person stands towards the group, a state of the game world (the group's reputation is its own module). */
export const NPC_ATTITUDES = ["HOSTILE", "SUSPICIOUS", "NEUTRAL", "FRIENDLY", "ALLIED"] as const;

/** Whether the person is alive, as far as the game master knows. */
export const NPC_LIFE_STATUSES = ["ALIVE", "DEAD", "MISSING", "UNKNOWN"] as const;

/** Kinds of relationship between two persons (`NPC_RELATIONSHIP` links). */
export const NPC_RELATIONSHIP_KINDS = [
  "ALLY",
  "CONFIDANT",
  "FRIEND",
  "FAMILY",
  "RIVAL",
  "ENEMY",
  "BUSINESS_PARTNER",
  "SUBORDINATE",
  "DISTRUSTS",
] as const;

/** Upper bounds in characters; the DTOs use the same values. */
export const NPC_DESCRIPTION_MAX_LENGTH = 50_000;
export const NPC_GM_NOTES_MAX_LENGTH = 20_000;
export const NPC_SECRET_MAX_LENGTH = 20_000;
export const NPC_APPEARANCE_MAX_LENGTH = 2_000;
export const NPC_VOICE_MAX_LENGTH = 500;
export const NPC_EPITHET_MAX_LENGTH = 160;
export const NPC_ROLE_LABEL_MAX_LENGTH = 80;
export const NPC_SPECIES_TEXT_MAX_LENGTH = 80;
/** Highest level of a person (as of a character). */
export const NPC_LEVEL_MAX = 20;

export const npcRoleEnum = pgEnum("npc_role", NPC_ROLES);
export const npcAttitudeEnum = pgEnum("npc_attitude", NPC_ATTITUDES);
export const npcLifeStatusEnum = pgEnum("npc_life_status", NPC_LIFE_STATUSES);

/**
 * A person of a campaign ("NPC"), the content of an asset of type `NPC` (name, summary, status and
 * tags belong to the asset). Players learn of a person through a content share. The species is a
 * reference (a species asset, global or the campaign's) or free text, never both; where the person
 * is staying names a place's asset without a reference, so the place stays archivable. The
 * composite foreign key keeps person and asset in one campaign. A person may have a stat block (an
 * actor of its asset, `actors.asset_id`); its `level` gives the stat block's proficiency bonus.
 */
export const npcs = pgTable(
  "npcs",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    assetId: uuid("asset_id").notNull(),
    role: npcRoleEnum("role").notNull().default("NEUTRAL"),
    roleLabel: text("role_label"),
    attitude: npcAttitudeEnum("attitude").notNull().default("NEUTRAL"),
    lifeStatus: npcLifeStatusEnum("life_status").notNull().default("ALIVE"),
    speciesAssetId: uuid("species_asset_id").references(() => assets.id, { onDelete: "restrict" }),
    speciesText: text("species_text"),
    /** The asset of the place where the person is staying. */
    locationAssetId: uuid("location_asset_id"),
    /** What players call the person, shown with the name. */
    epithet: text("epithet"),
    /** How the person looks and acts; part of the player view. */
    appearance: text("appearance"),
    /** How the game master voices the person; never part of the player view. */
    voice: text("voice"),
    /** Markdown; part of the player view. */
    description: text("description").notNull().default(""),
    /** Only for GMs and editors; never part of the player view. */
    gmNotes: text("gm_notes"),
    /** What players learn later; part of the player view once revealed. */
    secret: text("secret"),
    secretRevealedAt: timestamp("secret_revealed_at", { withTimezone: true }),
    /** The person's level, for the proficiency bonus of its stat block; null counts as level 1. */
    level: integer("level"),
  },
  (table) => [
    foreignKey({
      name: "npcs_asset_campaign_fk",
      columns: [table.assetId, table.campaignId],
      foreignColumns: [assets.id, assets.campaignId],
    }).onDelete("restrict"),
    uniqueActiveIndex("npcs_asset_active_unique_idx", [table.assetId], table.deletedAt),
    index("npcs_campaign_idx").on(table.campaignId, table.id),
    index("npcs_location_idx").on(table.campaignId, table.locationAssetId),
    check("npcs_species_one_check", sql`${table.speciesAssetId} is null or ${table.speciesText} is null`),
    check("npcs_level_check", sql`${table.level} is null or ${table.level} between 1 and ${sql.raw(String(NPC_LEVEL_MAX))}`),
    check("npcs_secret_revealed_check", sql`${table.secretRevealedAt} is null or ${table.secret} is not null`),
    check(
      "npcs_description_length_check",
      sql`char_length(${table.description}) <= ${sql.raw(String(NPC_DESCRIPTION_MAX_LENGTH))}`,
    ),
    check(
      "npcs_gm_notes_length_check",
      sql`${table.gmNotes} is null or char_length(${table.gmNotes}) between 1 and ${sql.raw(String(NPC_GM_NOTES_MAX_LENGTH))}`,
    ),
    check(
      "npcs_secret_length_check",
      sql`${table.secret} is null or char_length(${table.secret}) between 1 and ${sql.raw(String(NPC_SECRET_MAX_LENGTH))}`,
    ),
    check(
      "npcs_appearance_length_check",
      sql`${table.appearance} is null or char_length(${table.appearance}) between 1 and ${sql.raw(String(NPC_APPEARANCE_MAX_LENGTH))}`,
    ),
    check(
      "npcs_voice_length_check",
      sql`${table.voice} is null or char_length(${table.voice}) between 1 and ${sql.raw(String(NPC_VOICE_MAX_LENGTH))}`,
    ),
    check(
      "npcs_epithet_length_check",
      sql`${table.epithet} is null or char_length(${table.epithet}) between 1 and ${sql.raw(String(NPC_EPITHET_MAX_LENGTH))}`,
    ),
    check(
      "npcs_role_label_length_check",
      sql`${table.roleLabel} is null or char_length(${table.roleLabel}) between 1 and ${sql.raw(String(NPC_ROLE_LABEL_MAX_LENGTH))}`,
    ),
    check(
      "npcs_species_text_length_check",
      sql`${table.speciesText} is null or char_length(${table.speciesText}) between 1 and ${sql.raw(String(NPC_SPECIES_TEXT_MAX_LENGTH))}`,
    ),
  ],
);
