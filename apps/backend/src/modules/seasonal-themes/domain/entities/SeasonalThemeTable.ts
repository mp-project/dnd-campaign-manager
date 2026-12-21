import { sql } from "drizzle-orm";
import { check, pgEnum, pgTable, smallint, timestamp, uuid } from "drizzle-orm/pg-core";

import { users } from "../../../users/domain/entities/UsersTable.js";

/** The decorations a season brings; a new one needs its catalogue in the frontend first. */
export const SEASONAL_THEMES = ["WINTER"] as const;

/** `WINDOW`: shown from `startsAt` until `endsAt`. */
export const SEASONAL_THEME_MODES = ["OFF", "ON", "WINDOW"] as const;

export const seasonalThemeEnum = pgEnum("seasonal_theme", SEASONAL_THEMES);
export const seasonalThemeModeEnum = pgEnum("seasonal_theme_mode", SEASONAL_THEME_MODES);

/**
 * Which seasonal decoration the whole site shows: at most one row (`id` 1); without it nothing is
 * shown. Set only by the admin website through the kernel, never through the app's routes, so it
 * has no history; every change is logged as `seasonalTheme.changed`.
 */
export const seasonalThemeSettings = pgTable(
  "seasonal_theme_settings",
  {
    id: smallint("id").primaryKey().default(1),
    theme: seasonalThemeEnum("theme").notNull(),
    mode: seasonalThemeModeEnum("mode").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    /** The administrator who set it last; null once their account is gone. */
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  },
  (table) => [
    check("seasonal_theme_settings_single_row_check", sql`${table.id} = 1`),
    check(
      "seasonal_theme_settings_window_check",
      sql`${table.mode} <> 'WINDOW' or (${table.startsAt} is not null and ${table.endsAt} is not null and ${table.startsAt} < ${table.endsAt})`,
    ),
  ],
);

export type SeasonalThemeSettingsRow = typeof seasonalThemeSettings.$inferSelect;
