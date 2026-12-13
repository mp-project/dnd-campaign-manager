import { sql } from "drizzle-orm";
import { check, index, integer, jsonb, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";

import type { StoredCharacterState } from "../CharacterState.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";
import { users } from "../../../users/domain/entities/UsersTable.js";
import { characters } from "./CharactersTable.js";

/**
 * The live state of a character at the table (hit points lost, conditions, used resources and
 * slots …), one row per character, created with its first change. Untracked: it changes many
 * times a session, through commands with deltas; each change logs `character.stateChanged`.
 */
export const characterStates = pgTable(
  "character_states",
  {
    characterId: uuid("character_id")
      .primaryKey()
      .references(() => characters.id, { onDelete: "cascade" }),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    state: jsonb("state").$type<StoredCharacterState>().notNull(),
    /** Counts the changes, so clients can tell a newer state; never checked on a write. */
    version: integer("version").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  },
  (table) => [
    index("character_states_campaign_idx").on(table.campaignId),
    check("character_states_state_object_check", sql`jsonb_typeof(${table.state}) = 'object'`),
  ],
);
