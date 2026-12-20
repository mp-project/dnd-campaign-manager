import { sql } from "drizzle-orm";
import { jsonb, pgTable, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { baseColumns } from "../../../../core/db/schemaHelpers.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";
import type { ContentFilter } from "../ContentFilter.js";
import type { GameTableSettings } from "../GameTableSettings.js";
import type { Party } from "../Party.js";
import type { Progression } from "../Progression.js";
import type { PlayerRights } from "../PlayerRights.js";
import type { ReputationSettings } from "../ReputationSettings.js";
import type { TableRules } from "../TableRules.js";
import type { Units } from "../Units.js";

/**
 * Settings of one campaign, one jsonb column per section, checked by the section's schema. A
 * campaign without a row (or a section not stored yet) has the defaults. Sections come with the
 * modules that use them: table rules, player rights, units, the language content lists start with,
 * reputation, the group encounters are planned for, progression, the look of the game table.
 */
export const campaignSettings = pgTable(
  "campaign_settings",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    tableRules: jsonb("table_rules").$type<TableRules>().notNull().default(sql`'{}'::jsonb`),
    playerRights: jsonb("player_rights").$type<Partial<PlayerRights>>().notNull().default(sql`'{}'::jsonb`),
    units: jsonb("units").$type<Partial<Units>>().notNull().default(sql`'{}'::jsonb`),
    contentFilter: jsonb("content_filter").$type<Partial<ContentFilter>>().notNull().default(sql`'{}'::jsonb`),
    reputation: jsonb("reputation").$type<Partial<ReputationSettings>>().notNull().default(sql`'{}'::jsonb`),
    party: jsonb("party").$type<Partial<Party>>().notNull().default(sql`'{}'::jsonb`),
    progression: jsonb("progression").$type<Partial<Progression>>().notNull().default(sql`'{}'::jsonb`),
    gameTable: jsonb("game_table").$type<Partial<GameTableSettings>>().notNull().default(sql`'{}'::jsonb`),
  },
  (table) => [uniqueIndex("campaign_settings_campaign_id_unique_idx").on(table.campaignId)],
);

export type CampaignSettingsRow = typeof campaignSettings.$inferSelect;
