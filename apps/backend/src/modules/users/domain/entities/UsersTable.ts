import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import type { NotificationChannels } from "../NotificationChannels.js";
import { SYSTEM_ROLE, SYSTEM_ROLES } from "../../../../core/permissions/roles.js";

import { baseColumns, uniqueActiveIndex } from "../../../../core/db/schemaHelpers.js";

export const userSystemRoleEnum = pgEnum("user_system_role", SYSTEM_ROLES);
export const userStatusEnum = pgEnum("user_status", ["ACTIVE", "LOCKED", "DISABLED"]);
/** What a lock rests on: the terms of use, or the law (unlawful content). */
export const USER_LOCK_GROUNDS = ["TERMS", "LAW"] as const;
export const userLockGroundEnum = pgEnum("user_lock_ground", USER_LOCK_GROUNDS);

export const users = pgTable(
  "users",
  {
    ...baseColumns(),
    email: varchar("email", { length: 320 }).notNull(),
    // The account at the identity provider (Clerk `user_…`); null only for the system user.
    clerkUserId: varchar("clerk_user_id", { length: 64 }),
    displayName: varchar("display_name", { length: 120 }).notNull(),
    username: varchar("username", { length: 24 }).notNull().default("player"),
    userTag: varchar("user_tag", { length: 32 })
      .notNull()
      .default(sql`('player#' || lpad(floor(random() * 1000000)::int::text, 6, '0'))`),
    systemRole: userSystemRoleEnum("system_role").notNull().default(SYSTEM_ROLE.USER),
    status: userStatusEnum("status").notNull().default("ACTIVE"),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    /**
     * When the account asked to be deleted (or was deleted at the identity provider or by an
     * administrator); it is blocked from then on and its content goes with the next run of
     * `accounts.deletion`. The run sets `deletedAt` once the content is gone.
     */
    deletionRequestedAt: timestamp("deletion_requested_at", { withTimezone: true }),
    /**
     * An administrator keeps the account's data until then (an open report or block), at most three
     * years; the deletion waits for it.
     */
    retainUntil: timestamp("retain_until", { withTimezone: true }),
    retainReason: varchar("retain_reason", { length: 500 }),
    /** When the address, the account's own history and its sign-ins were removed (90 days later). */
    anonymizedAt: timestamp("anonymized_at", { withTimezone: true }),
    /**
     * The lock an administrator set (`status` LOCKED), as the account was told (Art. 17 DSA): until
     * when (null: for good; `accounts.locks` lifts it then), the facts, the ground and whether a
     * report led to it. Cleared when the account is unlocked; the history keeps them.
     */
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    lockReason: varchar("lock_reason", { length: 1000 }),
    lockGround: userLockGroundEnum("lock_ground"),
    lockReported: boolean("lock_reported"),
    /** The version of the terms of use the account agreed to (`TERMS_VERSION`) and when; null: none yet. */
    termsAcceptedVersion: varchar("terms_accepted_version", { length: 32 }),
    termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }),
    /** When the account closed the note on the test phase shown after its first sign-in; null: not yet. */
    betaNoticeSeenAt: timestamp("beta_notice_seen_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("users_email_active_unique_idx")
      .on(table.email)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex("users_user_tag_unique_idx").on(table.userTag),
    index("users_locked_until_idx")
      .on(table.lockedUntil)
      .where(sql`${table.status} = 'LOCKED' and ${table.lockedUntil} is not null`),
    index("users_deletion_idx")
      .on(table.deletionRequestedAt)
      .where(sql`${table.deletionRequestedAt} is not null and ${table.anonymizedAt} is null`),
    uniqueIndex("users_single_system_user_active_unique_idx")
      .on(table.systemRole)
      .where(
        sql`${table.systemRole} = 'SYSTEM' and ${table.deletedAt} is null`,
      ),
    uniqueIndex("users_clerk_user_id_active_unique_idx")
      .on(table.clerkUserId)
      .where(
        sql`${table.clerkUserId} is not null and ${table.deletedAt} is null`,
      ),
  ],
);

export const userSettings = pgTable(
  "user_settings",
  {
    ...baseColumns(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    locale: varchar("locale", { length: 12 }).notNull().default("de"),
    timezone: varchar("timezone", { length: 80 }).notNull().default("UTC"),
    reducedMotion: boolean("reduced_motion").notNull().default(false),
    /** Text size of the app in percent, 90 to 125 in steps of 5. */
    fontScale: smallint("font_scale").notNull().default(100),
    /** Whether the sidebar starts collapsed, on every device of the account. */
    sidebarCollapsed: boolean("sidebar_collapsed").notNull().default(false),
    /** Whether the site's seasonal decoration shows for this account while one runs. */
    seasonalDecor: boolean("seasonal_decor").notNull().default(true),
    /**
     * Channels per kind of notification (`NotificationChannels`); only what the account chose, the
     * rest is on (`notificationChannelsOf`).
     */
    notificationChannels: jsonb("notification_channels")
      .$type<Partial<NotificationChannels>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
  },
  (table) => [
    uniqueActiveIndex(
      "user_settings_user_id_active_unique_idx",
      [table.userId],
      table.deletedAt,
    ),
    check(
      "user_settings_font_scale_check",
      sql`${table.fontScale} between 90 and 125 and ${table.fontScale} % 5 = 0`,
    ),
  ],
);
