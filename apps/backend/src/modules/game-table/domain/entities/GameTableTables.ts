import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { assets } from "../../../assets/domain/entities/AssetsTable.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";
import { mediaFiles } from "../../../media/domain/entities/MediaTable.js";
import { sessions } from "../../../sessions/domain/entities/SessionsTable.js";
import { storylineSections } from "../../../storylines/domain/entities/StorylinesTable.js";

/**
 * A session as it runs at the game table: who is there, how long it paused and what the players' board shows. Live state without
 * history; that it runs, and since when, is the session's own state. One row per started session.
 */
export const gameTableRuns = pgTable(
  "game_table_runs",
  {
    sessionId: uuid("session_id")
      .primaryKey()
      .references(() => sessions.id, { onDelete: "cascade" }),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    /** Accounts sitting at the table; their characters are the group. */
    presentUserIds: uuid("present_user_ids").array().notNull().default(sql`'{}'::uuid[]`),
    /** Since when the session pauses; null: it goes on. */
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    /** Length of the pauses that are over. */
    pausedMs: bigint("paused_ms", { mode: "number" }).notNull().default(0),
    /** What the players' board shows: a scene, revealed story content or a character; null: nothing or a picture. */
    shownAssetId: uuid("shown_asset_id").references(() => assets.id, { onDelete: "set null" }),
    /** A picture of the campaign shown by itself. */
    shownMediaId: uuid("shown_media_id").references(() => mediaFiles.id, { onDelete: "set null" }),
    /** The variant of the shown scene; null: the scene as it is. */
    shownVariantKey: text("shown_variant_key"),
    shownAt: timestamp("shown_at", { withTimezone: true }),
  },
  (table) => [
    index("game_table_runs_campaign_idx").on(table.campaignId),
    index("game_table_runs_shown_idx").on(table.shownAssetId),
    check("game_table_runs_paused_check", sql`${table.pausedMs} >= 0`),
  ],
);

/**
 * The playthrough of a campaign across its sessions: one row per time the group was in a scene, in
 * the order it happened. The one not left yet is the current scene (at most one); none: free play.
 */
export const gameTableVisits = pgTable(
  "game_table_visits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    sequence: integer("sequence").generatedAlwaysAsIdentity().notNull(),
    /** The session it was entered in. */
    sessionId: uuid("session_id").references(() => sessions.id, { onDelete: "set null" }),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => storylineSections.id, { onDelete: "cascade" }),
    /** The scene's storyline and asset, so the path names scenes without loading every storyline. */
    storylineId: uuid("storyline_id").notNull(),
    sectionAssetId: uuid("section_asset_id").notNull(),
    /** What the group did in the end; null: not noted (or the scene has no outcomes). */
    outcomeKey: text("outcome_key"),
    /** Steps of the scene ticked off. */
    doneStepKeys: text("done_step_keys").array().notNull().default(sql`'{}'::text[]`),
    /** Effects of the scene taken over; applied ones stay when the scene is taken back. */
    appliedEffectKeys: text("applied_effect_keys").array().notNull().default(sql`'{}'::text[]`),
    /** The group came here by no way of the storyline. */
    offPlan: boolean("off_plan").notNull().default(false),
    /** The visit this scene was entered from, which taking the change back returns to; null: from free play. */
    previousVisitId: uuid("previous_visit_id"),
    enteredAt: timestamp("entered_at", { withTimezone: true }).notNull(),
    leftAt: timestamp("left_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("game_table_visits_current_unique_idx").on(table.campaignId).where(sql`${table.leftAt} is null`),
    index("game_table_visits_campaign_idx").on(table.campaignId, table.sequence),
    index("game_table_visits_session_idx").on(table.sessionId),
    index("game_table_visits_section_idx").on(table.sectionId),
  ],
);

/**
 * Where the group's characters went, one row per character and arrival: the newest row of a character
 * is where it is now (no place: unknown), all of them together which places were visited by whom.
 */
export const gameTableArrivals = pgTable(
  "game_table_arrivals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    sequence: integer("sequence").generatedAlwaysAsIdentity().notNull(),
    sessionId: uuid("session_id").references(() => sessions.id, { onDelete: "set null" }),
    characterAssetId: uuid("character_asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
    locationAssetId: uuid("location_asset_id").references(() => assets.id, { onDelete: "cascade" }),
    arrivedAt: timestamp("arrived_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("game_table_arrivals_campaign_idx").on(table.campaignId, table.characterAssetId, table.sequence),
    index("game_table_arrivals_session_idx").on(table.sessionId),
    index("game_table_arrivals_location_idx").on(table.locationAssetId),
  ],
);
