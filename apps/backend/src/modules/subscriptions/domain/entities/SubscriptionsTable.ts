import { pgEnum, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";

import { PLANS } from "../../../../core/entitlements/catalog.js";
import { users } from "../../../users/domain/entities/UsersTable.js";

export const subscriptionPlanEnum = pgEnum("subscription_plan", PLANS);

/** How the plan came to the account; payments add their provider later. */
export const SUBSCRIPTION_SOURCES = ["MANUAL"] as const;

export const subscriptionSourceEnum = pgEnum("subscription_source", SUBSCRIPTION_SOURCES);

/**
 * The plan of an account, if it has another than the default (Free): at most one row per account.
 * Without a row, or once `expiresAt` has passed, the account is Free. What a plan allows is not
 * stored here but in the catalog (`#core/entitlements`). Set only by the operators' script (later
 * by the payment provider's webhooks), never through the app's routes, so it has no history; every
 * change is logged as `subscription.changed`.
 */
export const subscriptions = pgTable("subscriptions", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  plan: subscriptionPlanEnum("plan").notNull(),
  source: subscriptionSourceEnum("source").notNull(),
  /** Null: runs until changed. */
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  /**
   * When the worker announced that the plan ran out (`subscriptions.expiry`), so it happens once;
   * cleared whenever the plan is set again.
   */
  expiryAnnouncedAt: timestamp("expiry_announced_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type SubscriptionRow = typeof subscriptions.$inferSelect;
