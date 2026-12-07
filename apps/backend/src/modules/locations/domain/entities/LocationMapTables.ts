import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { baseColumns, uniqueActiveIndex } from "../../../../core/db/schemaHelpers.js";
import { assets } from "../../../assets/domain/entities/AssetsTable.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";
import { locations } from "./LocationsTable.js";

/**
 * Where a place is drawn: `ATLAS` is its pin on the map of the place it lies in, `BOARD` its card
 * on the board of the places beside it. Each view keeps its own position.
 */
export const LOCATION_MAP_VIEWS = ["ATLAS", "BOARD"] as const;

/** Who sees a marker: only game master and editors, or everybody who reads its place. */
export const LOCATION_MARKER_VISIBILITIES = ["GM_ONLY", "WITH_LOCATION"] as const;

export const LOCATION_MARKER_LABEL_MAX_LENGTH = 120;
export const LOCATION_MARKER_NOTE_MAX_LENGTH = 2_000;

export const locationMapViewEnum = pgEnum("location_map_view", LOCATION_MAP_VIEWS);
export const locationMarkerVisibilityEnum = pgEnum("location_marker_visibility", LOCATION_MARKER_VISIBILITIES);

/** Positions are fractions of the picture (0 = left/top, 1 = right/bottom), so any size fits. */
const insidePicture = (column: unknown) => sql`${column} between 0 and 1`;

/**
 * The position of a place in one view (`LOCATION_MAP_VIEWS`), a row of its own with a version, so
 * moving a pin never conflicts with somebody changing the place. `asset_id` is the place's asset:
 * the position's history hangs off it. One row per place and view, created the first time the
 * place is put on the view and never deleted (only purged with the campaign).
 */
export const locationPositions = pgTable(
  "location_positions",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    locationId: uuid("location_id")
      .notNull()
      .references(() => locations.id, { onDelete: "restrict" }),
    assetId: uuid("asset_id").notNull(),
    view: locationMapViewEnum("view").notNull(),
    /** Both null while the place is off the view (the row stays, so undoing never collides). */
    x: doublePrecision("x"),
    y: doublePrecision("y"),
  },
  (table) => [
    foreignKey({
      name: "location_positions_asset_campaign_fk",
      columns: [table.assetId, table.campaignId],
      foreignColumns: [assets.id, assets.campaignId],
    }).onDelete("restrict"),
    uniqueIndex("location_positions_place_view_unique_idx").on(table.locationId, table.view),
    index("location_positions_campaign_idx").on(table.campaignId, table.view),
    check("location_positions_x_check", sql`${table.x} is null or ${insidePicture(table.x)}`),
    check("location_positions_y_check", sql`${table.y} is null or ${insidePicture(table.y)}`),
    check("location_positions_point_check", sql`(${table.x} is null) = (${table.y} is null)`),
  ],
);

/**
 * A numbered marker on the picture of a place (a room's furniture, a trap, a person): a label, and
 * optionally the content it stands for (an asset of the campaign, checked when written; neither a
 * reference nor a foreign key, so that content stays archivable and deletable: readers who can't
 * read it, or once it is gone, see only the label). `asset_id` is the place's asset.
 */
export const locationMarkers = pgTable(
  "location_markers",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    locationId: uuid("location_id")
      .notNull()
      .references(() => locations.id, { onDelete: "restrict" }),
    assetId: uuid("asset_id").notNull(),
    /** Shown on the marker; the next free one of the place when created. */
    number: integer("number").notNull(),
    label: text("label").notNull(),
    targetAssetId: uuid("target_asset_id"),
    /** Only for game master and editors. */
    gmNote: text("gm_note"),
    x: doublePrecision("x").notNull(),
    y: doublePrecision("y").notNull(),
    showLabel: boolean("show_label").notNull().default(false),
    visibility: locationMarkerVisibilityEnum("visibility").notNull().default("GM_ONLY"),
  },
  (table) => [
    foreignKey({
      name: "location_markers_asset_campaign_fk",
      columns: [table.assetId, table.campaignId],
      foreignColumns: [assets.id, assets.campaignId],
    }).onDelete("restrict"),
    uniqueActiveIndex("location_markers_place_number_unique_idx", [table.locationId, table.number], table.deletedAt),
    index("location_markers_campaign_idx").on(table.campaignId, table.locationId),
    index("location_markers_target_idx").on(table.targetAssetId),
    check("location_markers_number_check", sql`${table.number} > 0`),
    check("location_markers_x_check", insidePicture(table.x)),
    check("location_markers_y_check", insidePicture(table.y)),
    check(
      "location_markers_label_length_check",
      sql`char_length(${table.label}) between 1 and ${sql.raw(String(LOCATION_MARKER_LABEL_MAX_LENGTH))}`,
    ),
    check(
      "location_markers_gm_note_length_check",
      sql`${table.gmNote} is null or char_length(${table.gmNote}) between 1 and ${sql.raw(String(LOCATION_MARKER_NOTE_MAX_LENGTH))}`,
    ),
  ],
);
