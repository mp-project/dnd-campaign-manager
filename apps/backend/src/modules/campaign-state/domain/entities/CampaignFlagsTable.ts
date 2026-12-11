import { isNull, sql } from "drizzle-orm";
import { boolean, check, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { baseColumns } from "../../../../core/db/schemaHelpers.js";
import { campaigns } from "../../../campaigns/domain/entities/CampaignsTable.js";

/** Upper bounds; the DTOs use the same values. */
export const CAMPAIGN_FLAG_NAME_MAX_LENGTH = 120;
export const CAMPAIGN_FLAG_DESCRIPTION_MAX_LENGTH = 500;

/**
 * A story flag ("Story-Merker") of a campaign: something that happened in the game or not
 * ("Der Pakt ist gebrochen"), set or unset by the game master and editors. Storylines name flags in
 * the conditions of their connections and the effects of their scenes. Names are unique per
 * campaign regardless of case. `setAt` is stamped when the flag becomes set and cleared when it is
 * unset.
 */
export const campaignFlags = pgTable(
  "campaign_flags",
  {
    ...baseColumns(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Raw text, never rendered as HTML. */
    description: text("description"),
    isSet: boolean("is_set").notNull().default(false),
    setAt: timestamp("set_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("campaign_flags_campaign_name_active_unique_idx")
      .on(table.campaignId, sql`lower(${table.name})`)
      .where(isNull(table.deletedAt)),
    check(
      "campaign_flags_name_length_check",
      sql`char_length(${table.name}) between 1 and ${sql.raw(String(CAMPAIGN_FLAG_NAME_MAX_LENGTH))}`,
    ),
    check(
      "campaign_flags_description_length_check",
      sql`${table.description} is null or char_length(${table.description}) between 1 and ${sql.raw(String(CAMPAIGN_FLAG_DESCRIPTION_MAX_LENGTH))}`,
    ),
    check("campaign_flags_set_at_check", sql`${table.isSet} = (${table.setAt} is not null)`),
  ],
);

export type CampaignFlagRow = typeof campaignFlags.$inferSelect;
