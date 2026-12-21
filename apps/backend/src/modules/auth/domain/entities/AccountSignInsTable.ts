import { index, pgTable, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

import { users } from "../../../users/domain/entities/UsersTable.js";

/**
 * Sign-ins of an account (the first request of a new Clerk session), for the admin website's view
 * of what the account did. Untracked; kept 180 days (`AccountService.noteSignIn` drops older ones).
 */
export const accountSignIns = pgTable(
  "account_sign_ins",
  {
    id: uuid("id").defaultRandom().primaryKey().notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The session as a short hash (`noteSignIn`): ties entries together without naming it. */
    session: varchar("session", { length: 16 }).notNull(),
    signedInAt: timestamp("signed_in_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("account_sign_ins_user_idx").on(table.userId, table.signedInAt)],
);
