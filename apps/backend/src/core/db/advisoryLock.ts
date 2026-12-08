import { sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";

/**
 * Holds a transaction-scoped advisory lock on the key until the transaction ends, so two
 * transactions checking the same thing (a global code still free) run one after the other.
 */
export async function lockForKey(db: AppDatabase, key: string): Promise<void> {
  await db.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`);
}
