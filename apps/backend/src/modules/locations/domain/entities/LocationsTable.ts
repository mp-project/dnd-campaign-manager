import { sql } from "drizzle-orm";
import { check, foreignKey, index, jsonb, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { baseColumns, uniqueActiveIndex } from "../../../../core/db/schemaHelpers.js";
import { assets } from "../../../assets/domain/entities/AssetsTable.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";

/**
 * What a place is; each kind has its level in the hierarchy (`LOCATION_TYPE_LEVELS`): a world
 * holds regions, a region cities, villages, caves and other sites, those hold districts and
 * buildings, districts hold buildings, buildings hold rooms and sub-areas.
 */
export const LOCATION_TYPES = [
  "WORLD",
  "REGION",
  "CITY",
  "VILLAGE",
  "CAVE",
  "SITE",
  "DISTRICT",
  "BUILDING",
  "ROOM",
  "SUBAREA",
] as const;

/** How the characters get there: freely, under a condition, or only once it is discovered. */
export const LOCATION_ACCESSIBILITIES = ["OPEN", "RESTRICTED", "HIDDEN"] as const;

/** The state of the place in the game world. */
export const LOCATION_CONDITIONS = ["INTACT", "DAMAGED", "DESTROYED"] as const;

/** Kinds of ways between two places, how one travels them and how dangerous they are. */
export const LOCATION_CONNECTION_KINDS = [
  "TRADE_ROAD",
  "FOREST_PATH",
  "COAST_ROAD",
  "PATH",
  "SEA_ROUTE",
  "SECRET_PASSAGE",
] as const;
export const LOCATION_TRAVEL_MODES = ["FOOT", "MOUNT", "CART", "SHIP"] as const;
export const LOCATION_DANGERS = ["LOW", "MEDIUM", "HIGH"] as const;

/** Upper bounds in characters; the DTOs use the same values. */
export const LOCATION_DESCRIPTION_MAX_LENGTH = 50_000;
export const LOCATION_GM_NOTES_MAX_LENGTH = 20_000;
export const LOCATION_SECRET_MAX_LENGTH = 20_000;
export const LOCATION_ACCESS_CONDITION_MAX_LENGTH = 2_000;
export const LOCATION_EPITHET_MAX_LENGTH = 160;

export const locationTypeEnum = pgEnum("location_type", LOCATION_TYPES);
export const locationAccessibilityEnum = pgEnum("location_accessibility", LOCATION_ACCESSIBILITIES);
export const locationConditionEnum = pgEnum("location_condition", LOCATION_CONDITIONS);

/** One way from this place to another (`LocationConnectionSchema`); kept with the place. */
type StoredLocationConnection = {
  key: string;
  targetId: string;
  kind: (typeof LOCATION_CONNECTION_KINDS)[number];
  travelMinutes: number | null;
  travelMode: (typeof LOCATION_TRAVEL_MODES)[number] | null;
  danger: (typeof LOCATION_DANGERS)[number] | null;
  bidirectional: boolean;
  note: string | null;
};

/**
 * A place of a campaign, the content of an asset of type `LOCATION` (name, summary, status and
 * tags belong to the asset). `parent_id` places it in the hierarchy; the kinds' levels keep it
 * free of cycles. Players learn of a place through a content share. The composite foreign key
 * keeps place and asset in one campaign; a place is never global.
 */
export const locations = pgTable(
  "locations",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    assetId: uuid("asset_id").notNull(),
    parentId: uuid("parent_id"),
    locationType: locationTypeEnum("location_type").notNull(),
    accessibility: locationAccessibilityEnum("accessibility").notNull().default("OPEN"),
    /** For `RESTRICTED` the condition of entry, for `HIDDEN` how it is found; null when open. */
    accessCondition: text("access_condition"),
    /** What players call the place, shown with its name. */
    epithet: text("epithet"),
    condition: locationConditionEnum("condition").notNull().default("INTACT"),
    /** Markdown; part of the player view. */
    description: text("description").notNull().default(""),
    /** Only for GMs and editors; never part of the player view. */
    gmNotes: text("gm_notes"),
    /** What players learn later; part of the player view once revealed. */
    secret: text("secret"),
    secretRevealedAt: timestamp("secret_revealed_at", { withTimezone: true }),
    /** Ambience sounds (their assets) suggested at the table while the group is here; no references. */
    ambienceAssetIds: uuid("ambience_asset_ids").array().notNull().default(sql`'{}'::uuid[]`),
    /** Ways to other places of the campaign (`StoredLocationConnection`), checked by the DTOs. */
    connections: jsonb("connections").$type<StoredLocationConnection[]>().notNull().default(sql`'[]'::jsonb`),
  },
  (table) => [
    foreignKey({
      name: "locations_asset_campaign_fk",
      columns: [table.assetId, table.campaignId],
      foreignColumns: [assets.id, assets.campaignId],
    }).onDelete("restrict"),
    foreignKey({
      name: "locations_parent_fk",
      columns: [table.parentId],
      foreignColumns: [table.id],
    }).onDelete("restrict"),
    uniqueActiveIndex("locations_asset_active_unique_idx", [table.assetId], table.deletedAt),
    index("locations_campaign_idx").on(table.campaignId, table.id),
    index("locations_parent_idx").on(table.parentId),
    // Ways leading to a place (`connections @> [{ targetId }]`), asked on every read of a place.
    index("locations_connections_idx").using("gin", sql`${table.connections} jsonb_path_ops`),
    check("locations_parent_not_self_check", sql`${table.parentId} is null or ${table.parentId} <> ${table.id}`),
    check(
      "locations_access_condition_check",
      sql`${table.accessibility} <> 'OPEN' or ${table.accessCondition} is null`,
    ),
    check(
      "locations_secret_revealed_check",
      sql`${table.secretRevealedAt} is null or ${table.secret} is not null`,
    ),
    check(
      "locations_description_length_check",
      sql`char_length(${table.description}) <= ${sql.raw(String(LOCATION_DESCRIPTION_MAX_LENGTH))}`,
    ),
    check(
      "locations_gm_notes_length_check",
      sql`${table.gmNotes} is null or char_length(${table.gmNotes}) between 1 and ${sql.raw(String(LOCATION_GM_NOTES_MAX_LENGTH))}`,
    ),
    check(
      "locations_secret_length_check",
      sql`${table.secret} is null or char_length(${table.secret}) between 1 and ${sql.raw(String(LOCATION_SECRET_MAX_LENGTH))}`,
    ),
    check(
      "locations_access_condition_length_check",
      sql`${table.accessCondition} is null or char_length(${table.accessCondition}) between 1 and ${sql.raw(String(LOCATION_ACCESS_CONDITION_MAX_LENGTH))}`,
    ),
    check(
      "locations_epithet_length_check",
      sql`${table.epithet} is null or char_length(${table.epithet}) between 1 and ${sql.raw(String(LOCATION_EPITHET_MAX_LENGTH))}`,
    ),
    check("locations_connections_array_check", sql`jsonb_typeof(${table.connections}) = 'array'`),
  ],
);
