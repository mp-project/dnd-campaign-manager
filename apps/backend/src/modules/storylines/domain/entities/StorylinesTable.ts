import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  foreignKey,
  index,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { baseColumns, uniqueActiveIndex } from "../../../../core/db/schemaHelpers.js";
import { assets } from "../../../assets/domain/entities/AssetsTable.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";

/** Whether every scene leads on one way (linear) or the story branches. */
export const STORYLINE_STRUCTURES = ["LINEAR", "BRANCHING"] as const;

/**
 * Where the storyline stands in the game (the asset's status is about the content). Set freely by
 * the game master; playing its scenes doesn't move it.
 */
export const STORYLINE_STATES = ["PLANNED", "RUNNING", "COMPLETED", "ABANDONED"] as const;

/**
 * What a scene is: where the story starts, a scene on the way, one of its ends, or a side scene
 * (part of an act, on no way, possible once its entry condition holds).
 */
export const STORYLINE_SECTION_KINDS = ["START", "SCENE", "END", "SIDE"] as const;

/** How an end turns out for the group. */
export const STORYLINE_END_KINDS = ["GOOD", "BITTER", "BAD", "OPEN"] as const;

/** What happens in a step of a scene. */
export const STORYLINE_STEP_TYPES = ["EXPLORATION", "CONVERSATION", "COMBAT", "PUZZLE", "CUTSCENE"] as const;

/** Colours of a storyline's routes (story paths the game master marks connections with). */
export const STORYLINE_ROUTE_COLORS = ["BURGUNDY", "BLUE", "GREEN", "GOLD", "VIOLET", "SAND", "ROSE", "TEAL"] as const;

/** Canvases a storyline's scenes are laid out on: the whole board and the focus view. */
export const STORYLINE_POSITION_VIEWS = ["BOARD", "FOCUS"] as const;

/** Upper bounds; the DTOs use the same values. */
export const STORYLINE_DESCRIPTION_MAX_LENGTH = 50_000;
export const STORYLINE_GM_NOTES_MAX_LENGTH = 20_000;
export const STORYLINE_ACTS_MAX = 20;
export const STORYLINE_ACT_TITLE_MAX_LENGTH = 120;
export const STORYLINE_ACT_SUMMARY_MAX_LENGTH = 500;
export const STORYLINE_CONNECTIONS_MAX = 300;
export const STORYLINE_CONNECTION_NOTE_MAX_LENGTH = 200;
export const STORYLINE_SECTION_TEXT_MAX_LENGTH = 20_000;
export const STORYLINE_SECTION_OUTCOMES_MAX = 10;
export const STORYLINE_OUTCOME_LABEL_MAX_LENGTH = 80;
export const STORYLINE_SECTION_STEPS_MAX = 30;
export const STORYLINE_STEP_TITLE_MAX_LENGTH = 120;
export const STORYLINE_STEP_DESCRIPTION_MAX_LENGTH = 2_000;
export const STORYLINE_STEP_DURATION_MAX = 1_440;
export const STORYLINE_ROUTES_MAX = 12;
export const STORYLINE_ROUTE_NAME_MAX_LENGTH = 60;
export const STORYLINE_ROUTE_DESCRIPTION_MAX_LENGTH = 200;
export const STORYLINE_SECTION_EFFECTS_MAX = 20;
export const STORYLINE_EFFECT_NOTE_MAX_LENGTH = 200;
export const STORYLINE_POSITIONS_MAX = 300;
export const STORYLINE_SECTION_VARIANTS_MAX = 10;
export const STORYLINE_VARIANT_LABEL_MAX_LENGTH = 80;

export const storylineStructureEnum = pgEnum("storyline_structure", STORYLINE_STRUCTURES);
export const storylineStateEnum = pgEnum("storyline_state", STORYLINE_STATES);
export const storylineSectionKindEnum = pgEnum("storyline_section_kind", STORYLINE_SECTION_KINDS);
export const storylineEndKindEnum = pgEnum("storyline_end_kind", STORYLINE_END_KINDS);
export const storylinePositionViewEnum = pgEnum("storyline_position_view", STORYLINE_POSITION_VIEWS);

/**
 * A storyline of a campaign, the content of an asset of type `STORYLINE` (name, summary, status and
 * tags belong to the asset). Only game masters and editors read it. Its scenes are their own assets
 * (`storyline_sections`); the storyline holds the acts they are grouped in, the routes (named story
 * paths) and the connections between them (from the outcomes of one scene to another scene, with a
 * condition and a route), so the whole graph is one field with one version.
 */
export const storylines = pgTable(
  "storylines",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    assetId: uuid("asset_id").notNull(),
    structure: storylineStructureEnum("structure").notNull().default("BRANCHING"),
    state: storylineStateEnum("state").notNull().default("PLANNED"),
    /** Markdown. */
    description: text("description").notNull().default(""),
    /** Raw text, never rendered as HTML. */
    gmNotes: text("gm_notes"),
    /** The acts in order: `[{ key, title, summary }]`. */
    acts: jsonb("acts").notNull().default([]),
    /** `[{ key, fromSectionId, toSectionId, outcomeKeys, note, condition, routeKey }]`; no outcome keys: at every outcome. */
    connections: jsonb("connections").notNull().default([]),
    /** The story paths connections are marked with: `[{ key, name, color, description }]`. */
    routes: jsonb("routes").notNull().default([]),
    /** The playlist (its asset) that plays where a scene has none of its own; no reference. */
    playlistAssetId: uuid("playlist_asset_id"),
  },
  (table) => [
    foreignKey({
      name: "storylines_asset_campaign_fk",
      columns: [table.assetId, table.campaignId],
      foreignColumns: [assets.id, assets.campaignId],
    }).onDelete("restrict"),
    uniqueActiveIndex("storylines_asset_active_unique_idx", [table.assetId], table.deletedAt),
    index("storylines_campaign_idx").on(table.campaignId, table.id),
    check(
      "storylines_description_length_check",
      sql`char_length(${table.description}) <= ${sql.raw(String(STORYLINE_DESCRIPTION_MAX_LENGTH))}`,
    ),
    check(
      "storylines_gm_notes_length_check",
      sql`${table.gmNotes} is null or char_length(${table.gmNotes}) between 1 and ${sql.raw(String(STORYLINE_GM_NOTES_MAX_LENGTH))}`,
    ),
  ],
);

/**
 * A scene of a storyline, the content of an asset of type `STORYLINE_SECTION`. It lies in one of
 * the storyline's acts (or none), names what the group can do in it (`outcomes`, which the
 * storyline's connections start from), and how it unfolds (`steps`). An end (`kind` `END`) has how
 * it turns out and an epilogue, and no outcomes. `archivedWithStoryline` marks the scenes archiving
 * the storyline took along, so restoring it brings back exactly those.
 */
export const storylineSections = pgTable(
  "storyline_sections",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    assetId: uuid("asset_id").notNull(),
    storylineId: uuid("storyline_id")
      .notNull()
      .references(() => storylines.id, { onDelete: "restrict" }),
    /** The act it lies in; null: none. */
    actKey: text("act_key"),
    kind: storylineSectionKindEnum("kind").notNull().default("SCENE"),
    /** Set exactly for ends. */
    endKind: storylineEndKindEnum("end_kind"),
    /** The place it plays at. */
    locationAssetId: uuid("location_asset_id"),
    /** Markdown. */
    description: text("description").notNull().default(""),
    /** Markdown, read out at the table. */
    readAloud: text("read_aloud").notNull().default(""),
    /** Raw text, never rendered as HTML. */
    gmNotes: text("gm_notes"),
    /** Markdown, only for ends. */
    epilogue: text("epilogue"),
    /** What the group can do: `[{ key, label }]`. */
    outcomes: jsonb("outcomes").notNull().default([]),
    /** How it unfolds, in order. */
    steps: jsonb("steps").notNull().default([]),
    /** What should follow at an outcome (or every one), only suggested: `[{ key, outcomeKey, note, type, … }]`. */
    effects: jsonb("effects").notNull().default([]),
    /**
     * How the scene looks depending on the story so far, in order (the first whose condition holds
     * counts at the table, else the scene's own fields): `[{ key, label, condition, readAloud,
     * description, gmNotes, steps }]`, a null field: like the scene.
     */
    variants: jsonb("variants").notNull().default([]),
    /** Only side scenes: when they become possible (a storyline condition); null: always. */
    entryCondition: jsonb("entry_condition"),
    /** Only side scenes: may be played more than once. */
    repeatable: boolean("repeatable").notNull().default(false),
    /** Only ends: the storyline of the campaign the story goes on in (its asset; no reference). */
    nextStorylineAssetId: uuid("next_storyline_asset_id"),
    /** The scene's music: a playlist (its asset; else the storyline's) and ambience sounds; no references. */
    playlistAssetId: uuid("playlist_asset_id"),
    ambienceAssetIds: uuid("ambience_asset_ids").array().notNull().default(sql`'{}'::uuid[]`),
    archivedWithStoryline: boolean("archived_with_storyline").notNull().default(false),
  },
  (table) => [
    foreignKey({
      name: "storyline_sections_asset_campaign_fk",
      columns: [table.assetId, table.campaignId],
      foreignColumns: [assets.id, assets.campaignId],
    }).onDelete("restrict"),
    uniqueActiveIndex("storyline_sections_asset_active_unique_idx", [table.assetId], table.deletedAt),
    index("storyline_sections_storyline_idx").on(table.storylineId),
    index("storyline_sections_campaign_idx").on(table.campaignId, table.id),
    check("storyline_sections_end_kind_check", sql`(${table.kind}::text = 'END') = (${table.endKind} is not null)`),
    check("storyline_sections_epilogue_check", sql`${table.epilogue} is null or ${table.kind}::text = 'END'`),
    check(
      "storyline_sections_side_check",
      sql`${table.kind}::text = 'SIDE' or (${table.entryCondition} is null and not ${table.repeatable})`,
    ),
    check(
      "storyline_sections_next_storyline_check",
      sql`${table.nextStorylineAssetId} is null or ${table.kind}::text = 'END'`,
    ),
    check(
      "storyline_sections_text_length_check",
      sql`char_length(${table.description}) <= ${sql.raw(String(STORYLINE_DESCRIPTION_MAX_LENGTH))} and char_length(${table.readAloud}) <= ${sql.raw(String(STORYLINE_SECTION_TEXT_MAX_LENGTH))} and (${table.epilogue} is null or char_length(${table.epilogue}) <= ${sql.raw(String(STORYLINE_SECTION_TEXT_MAX_LENGTH))})`,
    ),
    check(
      "storyline_sections_gm_notes_length_check",
      sql`${table.gmNotes} is null or char_length(${table.gmNotes}) between 1 and ${sql.raw(String(STORYLINE_GM_NOTES_MAX_LENGTH))}`,
    ),
  ],
);

/**
 * Where a scene lies on a canvas of its storyline (world coordinates, any finite number). Layout
 * only: untracked, the last write wins; rows go with their scene.
 */
export const storylineSectionPositions = pgTable(
  "storyline_section_positions",
  {
    sectionId: uuid("section_id")
      .notNull()
      .references(() => storylineSections.id, { onDelete: "cascade" }),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    view: storylinePositionViewEnum("view").notNull(),
    x: doublePrecision("x").notNull(),
    y: doublePrecision("y").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ name: "storyline_section_positions_pk", columns: [table.sectionId, table.view] }),
    index("storyline_section_positions_campaign_idx").on(table.campaignId),
  ],
);
