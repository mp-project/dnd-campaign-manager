import { sql } from "drizzle-orm";
import { boolean, check, foreignKey, index, integer, jsonb, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";

import { baseColumns, uniqueActiveIndex } from "../../../../core/db/schemaHelpers.js";
import { assets } from "../../../assets/domain/entities/AssetsTable.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";

/** How a quest weighs in the campaign. */
export const QUEST_TYPES = ["MAIN", "SIDE", "WORLD"] as const;

/**
 * Where the quest stands in the game (the asset's status is about the content): planned by the game
 * master, offered to the group, accepted, and its two outcomes.
 */
export const QUEST_STATES = ["PLANNED", "OFFERED", "ACCEPTED", "COMPLETED", "FAILED"] as const;

/** The two outcomes; reaching one books the reputation changes named for it. */
export const QUEST_OUTCOMES = ["COMPLETED", "FAILED"] as const;

/** What an item of the compendium is to the quest. */
export const QUEST_ITEM_ROLES = ["NEEDED", "FOUND", "HANDED_IN"] as const;

/** Upper bounds; the DTOs use the same values. */
export const QUEST_DESCRIPTION_MAX_LENGTH = 50_000;
export const QUEST_GM_NOTES_MAX_LENGTH = 20_000;
export const QUEST_GOALS_MAX = 50;
export const QUEST_GOAL_TEXT_MAX_LENGTH = 300;
export const QUEST_PREREQUISITES_MAX = 20;
export const QUEST_PREREQUISITE_TEXT_MAX_LENGTH = 300;
export const QUEST_ITEMS_MAX = 30;
export const QUEST_REWARD_ITEMS_MAX = 30;
export const QUEST_REWARD_REPUTATION_MAX = 20;
export const QUEST_REWARD_TEXT_MAX_LENGTH = 500;
export const QUEST_EXPERIENCE_MAX = 10_000_000;
export const QUEST_COINS_MAX = 100_000_000;
export const QUEST_RUNS_MAX = 100;

export const questTypeEnum = pgEnum("quest_type", QUEST_TYPES);
export const questStateEnum = pgEnum("quest_state", QUEST_STATES);

/**
 * A quest of a campaign, the content of an asset of type `QUEST` (name, summary, status and tags
 * belong to the asset). Players learn of a quest through a content share. Giver, hand-in and the
 * place it is handed out at name assets without a reference (they stay archivable); items of the
 * quest and of its rewards are references, so they stay in use. `state` and `run` change only
 * through their own actions, which book or take back the group's reputation.
 */
export const quests = pgTable(
  "quests",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    assetId: uuid("asset_id").notNull(),
    type: questTypeEnum("type").notNull().default("SIDE"),
    state: questStateEnum("state").notNull().default("PLANNED"),
    /** The person or faction handing the quest out. */
    giverAssetId: uuid("giver_asset_id"),
    /** The person or faction it is handed in at; null: at the giver. */
    handInAssetId: uuid("hand_in_asset_id"),
    /** The place it is handed out at. */
    locationAssetId: uuid("location_asset_id"),
    /** Markdown; part of the player view. */
    description: text("description").notNull().default(""),
    /** Only for GMs and editors; never part of the player view. */
    gmNotes: text("gm_notes"),
    /** Steps of the quest with their progress; hidden ones stay out of the player view. */
    goals: jsonb("goals").notNull().default([]),
    /** Only for GMs and editors. */
    prerequisites: jsonb("prerequisites").notNull().default([]),
    /** Items of the compendium the quest needs, finds or hands in. */
    items: jsonb("items").notNull().default([]),
    rewards: jsonb("rewards").notNull().default({}),
    repeatable: boolean("repeatable").notNull().default(false),
    /** How often a repeatable quest may run; null: without limit. */
    maxRuns: integer("max_runs"),
    /** Which run this is (1 for the first); offering it again counts up. */
    run: integer("run").notNull().default(1),
  },
  (table) => [
    foreignKey({
      name: "quests_asset_campaign_fk",
      columns: [table.assetId, table.campaignId],
      foreignColumns: [assets.id, assets.campaignId],
    }).onDelete("restrict"),
    uniqueActiveIndex("quests_asset_active_unique_idx", [table.assetId], table.deletedAt),
    index("quests_campaign_idx").on(table.campaignId, table.id),
    check(
      "quests_runs_check",
      sql`${table.run} >= 1 and (${table.maxRuns} is null or (${table.repeatable} and ${table.maxRuns} between 1 and ${sql.raw(String(QUEST_RUNS_MAX))} and ${table.run} <= ${table.maxRuns}))`,
    ),
    check(
      "quests_description_length_check",
      sql`char_length(${table.description}) <= ${sql.raw(String(QUEST_DESCRIPTION_MAX_LENGTH))}`,
    ),
    check(
      "quests_gm_notes_length_check",
      sql`${table.gmNotes} is null or char_length(${table.gmNotes}) between 1 and ${sql.raw(String(QUEST_GM_NOTES_MAX_LENGTH))}`,
    ),
  ],
);
