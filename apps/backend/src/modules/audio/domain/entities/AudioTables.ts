import { sql } from "drizzle-orm";
import { boolean, check, foreignKey, index, integer, pgEnum, pgTable, uuid } from "drizzle-orm/pg-core";

import { baseColumns, uniqueActiveIndex } from "../../../../core/db/schemaHelpers.js";
import { assets } from "../../../assets/domain/entities/AssetsTable.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";

/** The mood a playlist sets at the table. */
export const PLAYLIST_MOODS = ["CALM", "TENSION", "MENACING", "COMBAT", "TRAVEL", "FESTIVE", "MYSTERY", "SAD"] as const;

/** `AMBIENCE`: a backdrop that plays beside music (rain, a tavern); `EFFECT`: a short sound played once. */
export const SOUND_KINDS = ["AMBIENCE", "EFFECT"] as const;

/** Volume in percent; the player mixes it with the listener's own settings. */
export const SOUND_VOLUME_MAX = 100;

export const playlistMoodEnum = pgEnum("playlist_mood", PLAYLIST_MOODS);
export const soundKindEnum = pgEnum("sound_kind", SOUND_KINDS);

/**
 * A playlist of a campaign, the content of an asset of type `PLAYLIST` (name, summary, status and
 * tags belong to the asset). Its tracks are the asset's `TRACK` media assignments (order, title,
 * artist as caption), so files, history and copies follow the media rules. Played only on the
 * game master's device for now; players hear along with the game table.
 */
export const playlists = pgTable(
  "playlists",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    assetId: uuid("asset_id").notNull(),
    mood: playlistMoodEnum("mood").notNull().default("CALM"),
  },
  (table) => [
    foreignKey({
      name: "playlists_asset_campaign_fk",
      columns: [table.assetId, table.campaignId],
      foreignColumns: [assets.id, assets.campaignId],
    }).onDelete("restrict"),
    uniqueActiveIndex("playlists_asset_active_unique_idx", [table.assetId], table.deletedAt),
    index("playlists_campaign_idx").on(table.campaignId, table.id),
  ],
);

/**
 * A sound of a campaign (ambience or effect), the content of an asset of type `SOUND`. Its file is
 * the asset's primary `TRACK` assignment (or the first one).
 */
export const sounds = pgTable(
  "sounds",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    assetId: uuid("asset_id").notNull(),
    kind: soundKindEnum("kind").notNull(),
    volume: integer("volume").notNull().default(80),
    /** Plays again from the start until stopped (ambience usually does). */
    loop: boolean("loop").notNull().default(false),
  },
  (table) => [
    foreignKey({
      name: "sounds_asset_campaign_fk",
      columns: [table.assetId, table.campaignId],
      foreignColumns: [assets.id, assets.campaignId],
    }).onDelete("restrict"),
    uniqueActiveIndex("sounds_asset_active_unique_idx", [table.assetId], table.deletedAt),
    index("sounds_campaign_idx").on(table.campaignId, table.id),
    check("sounds_volume_check", sql`${table.volume} between 0 and ${sql.raw(String(SOUND_VOLUME_MAX))}`),
  ],
);
