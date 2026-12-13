import { sql } from "drizzle-orm";
import { check, foreignKey, index, integer, jsonb, pgEnum, pgTable, smallint, text, uuid, varchar } from "drizzle-orm/pg-core";

import { baseColumns, uniqueActiveIndex } from "../../../../core/db/schemaHelpers.js";
import { ALIGNMENTS } from "../../../../core/rules/vocabulary.js";
import { assets } from "../../../assets/domain/entities/AssetsTable.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";
import { users } from "../../../users/domain/entities/UsersTable.js";

/** How the ability scores came about: the standard array, rolled (4d6, lowest dropped) or typed freely. */
export const ABILITY_METHODS = ["STANDARD_ARRAY", "ROLLED", "FREE"] as const;

/** Upper bounds in characters; the DTOs use the same values. */
export const CHARACTER_SHORT_TEXT_MAX = 60;
export const CHARACTER_TEXT_MAX = 5_000;
export const CHARACTER_LONG_TEXT_MAX = 50_000;
/** Most experience points a character holds (far beyond the 355 000 of level 20). */
export const CHARACTER_EXPERIENCE_MAX = 10_000_000;
/** At most this many classes per character (multiclassing) and feats taken outside the background. */
export const CHARACTER_CLASSES_MAX = 6;
export const CHARACTER_FEATS_MAX = 30;
/** At most this many cantrips and known or spellbook spells per class. */
export const CHARACTER_CANTRIPS_MAX = 20;
export const CHARACTER_SPELLS_MAX = 200;

export const abilityMethodEnum = pgEnum("character_ability_method", ABILITY_METHODS);
export const characterAlignmentEnum = pgEnum("character_alignment", ALIGNMENTS);

/** A character's choice of species as stored: the species's asset, chosen variants, size and answers. */
type StoredSpecies = {
  speciesAssetId: string;
  variantAssetIds: string[];
  size: string | null;
  choices: { grantKey: string; choiceKey: string; values: string[] }[];
};

/** A character's background as stored: its asset and the answers of the background's choices. */
type StoredBackground = {
  backgroundAssetId: string;
  abilityAllocations: Partial<Record<string, number>>;
  proficiencyChoices: Record<string, string[]>;
  featChoices: Record<string, string>;
  featFeatChoices: Record<string, Record<string, string[]>>;
  featureChoices: { grantKey: string; choiceKey: string; values: string[] }[];
};

/**
 * One class of a character: its asset, level, subclass and answers. The first class is the
 * starting class. `hitPointRolls` are the rolled hit points of levels 2 and up, in order; a level
 * without a roll takes the class's fixed value.
 */
type StoredClass = {
  key: string;
  classAssetId: string;
  level: number;
  subclassAssetId: string | null;
  choices: Record<string, string[]>;
  proficiencyChoices: Record<string, string[]>;
  featureChoices: { grantKey: string; choiceKey: string; values: string[] }[];
  subclassChoices: Record<string, string[]>;
  subclassFeatureChoices: { grantKey: string; choiceKey: string; values: string[] }[];
  hitPointRolls: number[];
  /** Cantrips and known (or spellbook) spells, as spell asset ids; missing in rows stored before spells. */
  cantrips?: string[];
  spells?: string[];
};

/** A feat taken outside the background (a level's feat, a gift of the game master), with its answers. */
type StoredFeat = {
  key: string;
  featAssetId: string;
  choices: Record<string, string[]>;
  featureChoices: { grantKey: string; choiceKey: string; values: string[] }[];
};

/** Values the sheet takes instead of computing them (house rules, items not modelled yet). */
export type StoredOverrides = {
  armorClass?: number;
  maxHitPoints?: number;
  initiative?: number;
  speed?: number;
  proficiencyBonus?: number;
  passivePerception?: number;
  savingThrows?: Partial<Record<string, number>>;
  skills?: Partial<Record<string, number>>;
};

/**
 * A character of a campaign (asset type `CHARACTER`): name, summary and status belong to the asset.
 * What the character is built from (species, background, classes, feats) is stored as chosen, with
 * the answers of their choices; everything the sheet shows besides is computed when it is read.
 * `player_id` is the player the character belongs to (null: not assigned yet).
 */
export const characters = pgTable(
  "characters",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    assetId: uuid("asset_id").notNull(),
    playerId: uuid("player_id").references(() => users.id, { onDelete: "set null" }),
    abilityMethod: abilityMethodEnum("ability_method").notNull().default("FREE"),
    abilities: jsonb("abilities").$type<Record<string, number>>().notNull(),
    species: jsonb("species").$type<StoredSpecies | null>(),
    background: jsonb("background").$type<StoredBackground | null>(),
    classes: jsonb("classes").$type<StoredClass[]>().notNull().default(sql`'[]'::jsonb`),
    feats: jsonb("feats").$type<StoredFeat[]>().notNull().default(sql`'[]'::jsonb`),
    overrides: jsonb("overrides").$type<StoredOverrides>().notNull().default(sql`'{}'::jsonb`),
    /** Experience points earned (awarded by the game master). */
    experience: integer("experience").notNull().default(0),
    /** The level the game master released by milestone (null: none yet); counts while the campaign advances by milestones. */
    milestoneLevel: smallint("milestone_level"),
    alignment: characterAlignmentEnum("alignment"),
    age: varchar("age", { length: CHARACTER_SHORT_TEXT_MAX }),
    height: varchar("height", { length: CHARACTER_SHORT_TEXT_MAX }),
    weight: varchar("weight", { length: CHARACTER_SHORT_TEXT_MAX }),
    appearance: text("appearance"),
    personality: text("personality"),
    ideals: text("ideals"),
    bonds: text("bonds"),
    flaws: text("flaws"),
    backstory: text("backstory"),
    /** Only for GMs and editors; never part of the player's view. */
    gmNotes: text("gm_notes"),
  },
  (table) => [
    foreignKey({
      name: "characters_asset_campaign_fk",
      columns: [table.assetId, table.campaignId],
      foreignColumns: [assets.id, assets.campaignId],
    }).onDelete("restrict"),
    uniqueActiveIndex("characters_asset_active_unique_idx", [table.assetId], table.deletedAt),
    index("characters_campaign_player_idx").on(table.campaignId, table.playerId),
    check("characters_experience_check", sql`${table.experience} between 0 and ${sql.raw(String(CHARACTER_EXPERIENCE_MAX))}`),
    check("characters_milestone_level_check", sql`${table.milestoneLevel} is null or ${table.milestoneLevel} between 1 and 20`),
    check("characters_classes_array_check", sql`jsonb_typeof(${table.classes}) = 'array'`),
    check("characters_feats_array_check", sql`jsonb_typeof(${table.feats}) = 'array'`),
    check(
      "characters_texts_length_check",
      sql`coalesce(char_length(${table.appearance}), 0) <= ${sql.raw(String(CHARACTER_TEXT_MAX))}
        and coalesce(char_length(${table.personality}), 0) <= ${sql.raw(String(CHARACTER_TEXT_MAX))}
        and coalesce(char_length(${table.ideals}), 0) <= ${sql.raw(String(CHARACTER_TEXT_MAX))}
        and coalesce(char_length(${table.bonds}), 0) <= ${sql.raw(String(CHARACTER_TEXT_MAX))}
        and coalesce(char_length(${table.flaws}), 0) <= ${sql.raw(String(CHARACTER_TEXT_MAX))}
        and coalesce(char_length(${table.backstory}), 0) <= ${sql.raw(String(CHARACTER_LONG_TEXT_MAX))}
        and coalesce(char_length(${table.gmNotes}), 0) <= ${sql.raw(String(CHARACTER_LONG_TEXT_MAX))}`,
    ),
  ],
);
