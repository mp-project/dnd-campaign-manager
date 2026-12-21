import { sql } from "drizzle-orm";
import { check, foreignKey, index, integer, jsonb, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";

import { baseColumns, uniqueActiveIndex } from "../../../../core/db/schemaHelpers.js";
import { ENCOUNTER_DIFFICULTIES } from "../../../../core/rules/encounterDifficulty.js";
import { assets } from "../../../assets/domain/entities/AssetsTable.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";

/** What kind of scene the encounter is. */
export const ENCOUNTER_TYPES = ["COMBAT", "PUZZLE", "SOCIAL", "EXPLORATION", "EVENT", "MIXED"] as const;

/**
 * Where the encounter stands in the game (the asset's status is about the content): planned,
 * running at the table, done (with an outcome) or dropped.
 */
export const ENCOUNTER_STATES = ["PLANNED", "ACTIVE", "COMPLETED", "DISCARDED"] as const;

/** How a completed encounter ended; a victory or defeat books the reputation named for it. */
export const ENCOUNTER_OUTCOMES = ["VICTORY", "DEFEAT", "ESCAPE", "OTHER"] as const;

/** The outcomes that book reputation. */
export const ENCOUNTER_BOOKING_OUTCOMES = ["VICTORY", "DEFEAT"] as const;

/** When the encounter happens; the condition itself is text until storylines bring conditions. */
export const ENCOUNTER_TRIGGERS = ["ON_ENTER_LOCATION", "TIME_OF_DAY", "MANUAL", "QUEST_CONDITION"] as const;

/** The alignment of the other side. */
export const ENCOUNTER_ALIGNMENTS = ["GOOD", "NEUTRAL", "EVIL"] as const;

/** Which side a person takes. */
export const ENCOUNTER_SIDES = ["ALLY", "ENEMY", "NEUTRAL"] as const;

/** How the grid lies over the battle map's picture. */
export const BATTLEMAP_GRID_COLORS = ["LIGHT", "DARK"] as const;

/** Upper bounds; the DTOs use the same values. */
export const ENCOUNTER_DESCRIPTION_MAX_LENGTH = 50_000;
export const ENCOUNTER_GM_NOTES_MAX_LENGTH = 20_000;
export const ENCOUNTER_TRIGGER_TEXT_MAX_LENGTH = 500;
export const ENCOUNTER_PHASES_MAX = 30;
export const ENCOUNTER_PHASE_NAME_MAX_LENGTH = 120;
export const ENCOUNTER_PHASE_TEXT_MAX_LENGTH = 5_000;
export const ENCOUNTER_CHALLENGES_MAX = 30;
export const ENCOUNTER_CHALLENGE_NAME_MAX_LENGTH = 120;
export const ENCOUNTER_CHALLENGE_NOTE_MAX_LENGTH = 1_000;
export const ENCOUNTER_MONSTERS_MAX = 30;
export const ENCOUNTER_MONSTER_COUNT_MAX = 100;
export const ENCOUNTER_NPCS_MAX = 30;
export const ENCOUNTER_REWARD_ITEMS_MAX = 30;
export const ENCOUNTER_REWARD_REPUTATION_MAX = 20;
export const ENCOUNTER_REWARD_TEXT_MAX_LENGTH = 500;
export const ENCOUNTER_EXPERIENCE_MAX = 10_000_000;
export const ENCOUNTER_PARTY_SIZE_MAX = 10;

export const encounterTypeEnum = pgEnum("encounter_type", ENCOUNTER_TYPES);
export const encounterStateEnum = pgEnum("encounter_state", ENCOUNTER_STATES);
export const encounterOutcomeEnum = pgEnum("encounter_outcome", ENCOUNTER_OUTCOMES);
export const encounterTriggerEnum = pgEnum("encounter_trigger", ENCOUNTER_TRIGGERS);
export const encounterAlignmentEnum = pgEnum("encounter_alignment", ENCOUNTER_ALIGNMENTS);
export const encounterDifficultyEnum = pgEnum("encounter_difficulty", ENCOUNTER_DIFFICULTIES);

/**
 * An encounter of a campaign, the content of an asset of type `ENCOUNTER` (name, summary, status and
 * tags belong to the asset). Players learn of an encounter through a content share and see only its
 * frame. Its place and persons name assets without a reference (they stay archivable); its monsters
 * and the items of its reward are references, so they stay in use. `state` and `outcome` change only
 * through their own action, which books or takes back the group's reputation. The battle map's
 * picture is the asset's `asset_media` with role `BATTLEMAP`; `battlemap` is the grid over it.
 */
export const encounters = pgTable(
  "encounters",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    assetId: uuid("asset_id").notNull(),
    type: encounterTypeEnum("type").notNull().default("COMBAT"),
    state: encounterStateEnum("state").notNull().default("PLANNED"),
    /** Set exactly while the encounter is completed. */
    outcome: encounterOutcomeEnum("outcome"),
    /** The place it happens at. */
    locationAssetId: uuid("location_asset_id"),
    opposingAlignment: encounterAlignmentEnum("opposing_alignment"),
    triggerTiming: encounterTriggerEnum("trigger_timing"),
    /** The condition as written. */
    triggerText: text("trigger_text"),
    /** Music at the table: a playlist and sounds (ambience, effects), their assets; no references. */
    playlistAssetId: uuid("playlist_asset_id"),
    soundAssetIds: uuid("sound_asset_ids").array().notNull().default(sql`'{}'::uuid[]`),
    /** Markdown; part of the player view. */
    description: text("description").notNull().default(""),
    /** Only for GMs and editors; never part of the player view. */
    gmNotes: text("gm_notes"),
    /** The game master's own judgement over the computed difficulty. */
    difficultyOverride: encounterDifficultyEnum("difficulty_override"),
    /** The group this encounter is planned for; null: the campaign's group. */
    partySize: integer("party_size"),
    partyLevel: integer("party_level"),
    /** How it unfolds, in order. */
    phases: jsonb("phases").notNull().default([]),
    /** Checks the group faces. */
    challenges: jsonb("challenges").notNull().default([]),
    /** Monsters of the campaign with how many of them. */
    monsters: jsonb("monsters").notNull().default([]),
    /** Persons of the campaign with the side they take. */
    npcs: jsonb("npcs").notNull().default([]),
    rewards: jsonb("rewards").notNull().default({}),
    /** The grid over the battle map's picture; null: none planned. */
    battlemap: jsonb("battlemap"),
  },
  (table) => [
    foreignKey({
      name: "encounters_asset_campaign_fk",
      columns: [table.assetId, table.campaignId],
      foreignColumns: [assets.id, assets.campaignId],
    }).onDelete("restrict"),
    uniqueActiveIndex("encounters_asset_active_unique_idx", [table.assetId], table.deletedAt),
    index("encounters_campaign_idx").on(table.campaignId, table.id),
    check("encounters_outcome_check", sql`(${table.state}::text = 'COMPLETED') = (${table.outcome} is not null)`),
    check(
      "encounters_party_check",
      sql`(${table.partySize} is null) = (${table.partyLevel} is null) and (${table.partySize} is null or (${table.partySize} between 1 and ${sql.raw(String(ENCOUNTER_PARTY_SIZE_MAX))} and ${table.partyLevel} between 1 and 20))`,
    ),
    check(
      "encounters_trigger_text_check",
      sql`${table.triggerText} is null or char_length(${table.triggerText}) between 1 and ${sql.raw(String(ENCOUNTER_TRIGGER_TEXT_MAX_LENGTH))}`,
    ),
    check(
      "encounters_description_length_check",
      sql`char_length(${table.description}) <= ${sql.raw(String(ENCOUNTER_DESCRIPTION_MAX_LENGTH))}`,
    ),
    check(
      "encounters_gm_notes_length_check",
      sql`${table.gmNotes} is null or char_length(${table.gmNotes}) between 1 and ${sql.raw(String(ENCOUNTER_GM_NOTES_MAX_LENGTH))}`,
    ),
  ],
);
