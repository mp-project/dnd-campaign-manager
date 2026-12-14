import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { baseColumns } from "../../../../core/db/schemaHelpers.js";
import {
  CHRONICLE_ENTRY_KINDS,
  CHRONICLE_ENTRY_VISIBILITIES,
} from "../../../../core/chronicle/fact.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";
import { sessions } from "../../../sessions/domain/entities/SessionsTable.js";

export {
  CHRONICLE_ENTRY_KINDS,
  CHRONICLE_ENTRY_VISIBILITIES,
  type ChronicleEntryKind,
  type ChronicleEntryVisibility,
} from "../../../../core/chronicle/fact.js";

/** Upper bound of a written entry; the DTOs use the same value. */
export const CHRONICLE_TEXT_MAX_LENGTH = 4000;

export const chronicleEntryKindEnum = pgEnum("chronicle_entry_kind", CHRONICLE_ENTRY_KINDS);
export const chronicleEntryVisibilityEnum = pgEnum("chronicle_entry_visibility", CHRONICLE_ENTRY_VISIBILITIES);

/**
 * What happened in a campaign, entry by entry. Written by the game master and editors (`text`,
 * Markdown with mentions) or recorded from what the other modules report (`code` and `params`: codes,
 * numbers and ids only, the text is built by the reader's app in their language, names looked up
 * live; `sourceEventId` makes each report one entry). An entry belongs to the session it happened in
 * (found by time when it is recorded, moved by hand), or to none ("between the sessions").
 * `subjectAssetId` is the content it is about: a player reads the entry only while they read that.
 * An open thread (`openThread`) is something still to follow up, done once `resolvedAt` is set. No
 * history: the chronicle is itself the record, its sources keep theirs.
 */
export const chronicleEntries = pgTable(
  "chronicle_entries",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id").references(() => sessions.id, { onDelete: "set null" }),
    kind: chronicleEntryKindEnum("kind").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    text: text("text"),
    code: text("code"),
    params: jsonb("params").notNull().default({}),
    subjectAssetId: uuid("subject_asset_id"),
    visibility: chronicleEntryVisibilityEnum("visibility").notNull().default("GM_ONLY"),
    /** With `PLAYERS`: only these players (null: every player). */
    visibleTo: uuid("visible_to").array(),
    openThread: boolean("open_thread").notNull().default(false),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    sourceEventId: uuid("source_event_id"),
  },
  (table) => [
    index("chronicle_entries_campaign_occurred_idx").on(table.campaignId, table.occurredAt, table.id),
    index("chronicle_entries_session_idx").on(table.sessionId),
    uniqueIndex("chronicle_entries_source_event_unique_idx").on(table.sourceEventId),
    check("chronicle_entries_text_or_code_check", sql`(${table.text} is null) <> (${table.code} is null)`),
    check(
      "chronicle_entries_text_length_check",
      sql`${table.text} is null or char_length(${table.text}) between 1 and ${sql.raw(String(CHRONICLE_TEXT_MAX_LENGTH))}`,
    ),
    check("chronicle_entries_resolved_check", sql`${table.resolvedAt} is null or ${table.openThread}`),
    check("chronicle_entries_visible_to_check", sql`${table.visibleTo} is null or ${table.visibility} = 'PLAYERS'`),
  ],
);

export type ChronicleEntryRow = typeof chronicleEntries.$inferSelect;
