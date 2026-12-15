import { sql } from "drizzle-orm";
import { boolean, check, foreignKey, index, integer, jsonb, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";

import { baseColumns, uniqueActiveIndex } from "../../../../core/db/schemaHelpers.js";
import { TEXT_CONTENT_FORMATS } from "../../../../core/text/contentFormat.js";
import { assets } from "../../../assets/domain/entities/AssetsTable.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";

/**
 * What a note is (decision A10): a note, a handout for the players (with media), lore (world
 * knowledge: gods, history, cultures), a clue (Auftrag 25) or a journal entry (a player's diary).
 */
export const NOTE_CATEGORIES = ["NOTE", "HANDOUT", "LORE", "CLUE", "JOURNAL"] as const;

/**
 * Who reads a note besides its author: nobody (`PRIVATE`, not even the game master), the game
 * master and editors (`GM_ONLY`), the players in `visibleTo` as well (`SELECTED`), or every member
 * (`ALL`). Game master and editors read every note that isn't private to somebody else.
 */
export const NOTE_VISIBILITIES = ["PRIVATE", "GM_ONLY", "SELECTED", "ALL"] as const;
export const NOTE_CONTENT_FORMATS = TEXT_CONTENT_FORMATS;

/** Upper bounds in characters; the DTOs use the same values. */
export const NOTE_CONTENT_MAX_LENGTH = 100_000;
export const NOTE_GM_NOTES_MAX_LENGTH = 20_000;

export const noteCategoryEnum = pgEnum("note_category", NOTE_CATEGORIES);
export const noteVisibilityEnum = pgEnum("note_visibility", NOTE_VISIBILITIES);
export const noteContentFormatEnum = pgEnum("note_content_format", NOTE_CONTENT_FORMATS);

/**
 * Text content of an asset of type `NOTE`. Name, summary and status belong to the asset. The
 * composite foreign key keeps note and asset in one campaign; a note is never global.
 */
export const notes = pgTable(
  "notes",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    assetId: uuid("asset_id").notNull(),
    category: noteCategoryEnum("category").notNull().default("NOTE"),
    visibility: noteVisibilityEnum("visibility").notNull().default("GM_ONLY"),
    /** Accounts that read a `SELECTED` note (players of the campaign); empty otherwise. */
    visibleTo: jsonb("visible_to").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    /** Pinned notes come first in the lists. */
    pinned: boolean("pinned").notNull().default(false),
    contentFormat: noteContentFormatEnum("content_format").notNull().default("MARKDOWN"),
    content: text("content").notNull(),
    /** Only for GMs and editors; never part of the player view. */
    gmNotes: text("gm_notes"),
    sortOrder: integer("sort_order").notNull().default(0),
    /**
     * The one account that reads the note's history, fixed when it is written: a player writing it,
     * or the author once it is private. It stays when the author leaves, is removed or promoted, so
     * game master and editors never read how it came about. Null: the usual rights.
     */
    historyOwnerId: uuid("history_owner_id"),
  },
  (table) => [
    foreignKey({
      name: "notes_asset_campaign_fk",
      columns: [table.assetId, table.campaignId],
      foreignColumns: [assets.id, assets.campaignId],
    }).onDelete("restrict"),
    uniqueActiveIndex("notes_asset_active_unique_idx", [table.assetId], table.deletedAt),
    index("notes_campaign_sort_idx").on(table.campaignId, table.sortOrder, table.id),
    check("notes_sort_order_check", sql`${table.sortOrder} >= 0`),
    check(
      "notes_visible_to_check",
      sql`(${table.visibility} = 'SELECTED') = (jsonb_array_length(${table.visibleTo}) > 0)`,
    ),
    check(
      "notes_content_length_check",
      sql`char_length(${table.content}) <= ${sql.raw(String(NOTE_CONTENT_MAX_LENGTH))}`,
    ),
    check(
      "notes_gm_notes_length_check",
      sql`${table.gmNotes} is null or char_length(${table.gmNotes}) between 1 and ${sql.raw(
        String(NOTE_GM_NOTES_MAX_LENGTH),
      )}`,
    ),
  ],
);
