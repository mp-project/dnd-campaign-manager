import { sql } from "drizzle-orm";
import { check, foreignKey, index, integer, jsonb, pgEnum, pgTable, text, uuid, varchar } from "drizzle-orm/pg-core";

import { baseColumns, uniqueActiveIndex } from "../../../../core/db/schemaHelpers.js";
import { CHALLENGE_RATINGS } from "../../../../core/rules/vocabulary.js";
import { actors } from "../../../actors/domain/entities/ActorsTable.js";
import { assets } from "../../../assets/domain/entities/AssetsTable.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";

/** Where a creature lives; a monster names any number of them. */
export const MONSTER_HABITATS = [
  "ARCTIC",
  "COASTAL",
  "DESERT",
  "FOREST",
  "GRASSLAND",
  "HILL",
  "MOUNTAIN",
  "SWAMP",
  "UNDERDARK",
  "UNDERWATER",
  "URBAN",
  "PLANAR",
] as const;

/**
 * How much the players know of a monster shared with them: what it looks like, what it is
 * (`KNOWN`: alignment, challenge rating, habitats, languages), or its stat block (`FULL`: the
 * areas of `revealedSections`).
 */
export const MONSTER_KNOWLEDGE_LEVELS = ["APPEARANCE", "KNOWN", "FULL"] as const;

/** Areas of the stat block players read at `FULL` knowledge. Hit points are never shown as a number. */
export const MONSTER_REVEALED_SECTIONS = ["ARMOR_CLASS", "DEFENSES", "SPEEDS_SENSES", "TRAITS", "ACTIONS"] as const;

export const MONSTER_EPITHET_MAX_LENGTH = 160;
export const MONSTER_DESCRIPTION_MAX_LENGTH = 20_000;
export const MONSTER_GM_NOTES_MAX_LENGTH = 20_000;
export const MONSTER_EXPERIENCE_MAX = 1_000_000;

const CHALLENGE_RATING_LIST = Object.keys(CHALLENGE_RATINGS)
  .map((rating) => `'${rating}'`)
  .join(", ");

export const monsterKnowledgeEnum = pgEnum("monster_knowledge", MONSTER_KNOWLEDGE_LEVELS);

/**
 * A monster of a campaign, the content of an asset of type `MONSTER` (name, summary, status and
 * tags belong to the asset) with its stat block as an actor (`actor_id`). Players learn of a monster
 * through a content share and see as much as `knowledge` and `revealed_sections` allow. Loot names
 * items of the compendium (references of kind `LOOT`); rolling it comes with the game table.
 */
export const monsters = pgTable(
  "monsters",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    assetId: uuid("asset_id").notNull(),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => actors.id, { onDelete: "restrict" }),
    /** `0`, `1/8`, `1/4`, `1/2`, `1` … `30`. */
    challengeRating: varchar("challenge_rating", { length: 4 }).notNull().default("1"),
    /** Replaces the experience of the challenge rating; null takes the table's. */
    experiencePoints: integer("experience_points"),
    habitats: text("habitats").array().notNull().default(sql`'{}'::text[]`),
    epithet: text("epithet"),
    /** Markdown; part of the player view. */
    description: text("description").notNull().default(""),
    /** Only for GMs and editors; never part of the player view. */
    gmNotes: text("gm_notes"),
    /** `MonsterLoot`: items with a chance and coins as dice; only for GMs and editors. */
    loot: jsonb("loot").notNull().default({ items: [], coins: [] }),
    /** Where an imported monster comes from (`{ source, key }`); set by the import only. */
    sourceRef: jsonb("source_ref"),
    knowledge: monsterKnowledgeEnum("knowledge").notNull().default("APPEARANCE"),
    revealedSections: text("revealed_sections").array().notNull().default(sql`'{}'::text[]`),
  },
  (table) => [
    foreignKey({
      name: "monsters_asset_campaign_fk",
      columns: [table.assetId, table.campaignId],
      foreignColumns: [assets.id, assets.campaignId],
    }).onDelete("restrict"),
    uniqueActiveIndex("monsters_asset_active_unique_idx", [table.assetId], table.deletedAt),
    uniqueActiveIndex("monsters_actor_active_unique_idx", [table.actorId], table.deletedAt),
    index("monsters_campaign_idx").on(table.campaignId, table.id),
    check("monsters_challenge_rating_check", sql.raw(`challenge_rating in (${CHALLENGE_RATING_LIST})`)),
    check(
      "monsters_experience_points_check",
      sql`${table.experiencePoints} is null or ${table.experiencePoints} between 0 and ${sql.raw(String(MONSTER_EXPERIENCE_MAX))}`,
    ),
  ],
);
