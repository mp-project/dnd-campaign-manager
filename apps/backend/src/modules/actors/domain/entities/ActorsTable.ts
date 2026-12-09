import { foreignKey, index, jsonb, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";

import { baseColumns, uniqueActiveIndex } from "../../../../core/db/schemaHelpers.js";
import { ALIGNMENTS, CREATURE_SIZES, CREATURE_TYPES } from "../../../../core/rules/vocabulary.js";
import { assets } from "../../../assets/domain/entities/AssetsTable.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";

export const actorSizeEnum = pgEnum("actor_size", CREATURE_SIZES);
export const actorCreatureTypeEnum = pgEnum("actor_creature_type", CREATURE_TYPES);
export const actorAlignmentEnum = pgEnum("actor_alignment", ALIGNMENTS);

/**
 * The stat block of a creature of a campaign: a monster's now, later a person's and a character's.
 * It belongs to the asset of that content (one actor per asset) and is written by the module owning
 * the asset in its own action, never on its own. Each area of the stat block is one jsonb part with
 * base values only; what follows from them (modifiers, saving throws, skills, passive perception,
 * armor class, hit points, initiative) is computed on reading (`deriveStatBlock`). Running state
 * (hit points taken, conditions) comes with instances at the game table.
 */
export const actors = pgTable(
  "actors",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    assetId: uuid("asset_id").notNull(),
    size: actorSizeEnum("size").notNull().default("MEDIUM"),
    creatureType: actorCreatureTypeEnum("creature_type").notNull().default("HUMANOID"),
    /** Tags after the type, e.g. "goblinoid" or "shapechanger". */
    creatureSubtype: text("creature_subtype"),
    alignment: actorAlignmentEnum("alignment"),
    /** `StatBlockAbilities`: score and saving throw of each ability. */
    abilities: jsonb("abilities").notNull(),
    /** `StatBlockSkill[]` */
    skills: jsonb("skills").notNull().default([]),
    /** `StatBlockSpeed[]`, in feet. */
    speeds: jsonb("speeds").notNull().default([]),
    /** `StatBlockSense[]`, in feet. */
    senses: jsonb("senses").notNull().default([]),
    /** `StatBlockLanguages`: languages and telepathy. */
    languages: jsonb("languages").notNull(),
    /** `StatBlockDefense[]`: resistances, immunities, vulnerabilities, condition immunities. */
    defenses: jsonb("defenses").notNull().default([]),
    /** `StatBlockCombat`: armor class, hit points, initiative and the values that replace computed ones. */
    combat: jsonb("combat").notNull(),
    /** `StatBlockTrait[]`: traits and actions (bonus actions, reactions, legendary and lair actions). */
    traits: jsonb("traits").notNull().default([]),
  },
  (table) => [
    foreignKey({
      name: "actors_asset_campaign_fk",
      columns: [table.assetId, table.campaignId],
      foreignColumns: [assets.id, assets.campaignId],
    }).onDelete("restrict"),
    uniqueActiveIndex("actors_asset_active_unique_idx", [table.assetId], table.deletedAt),
    index("actors_campaign_idx").on(table.campaignId, table.id),
  ],
);
