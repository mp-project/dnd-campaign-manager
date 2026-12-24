import { sql } from "drizzle-orm";
import type { Pool } from "pg";

import type { AppDatabase } from "#core/db/pool";

/** A session advisory lock held until released. */
export type HeldLock = { release: () => Promise<void> };

/**
 * Holds a transaction-scoped advisory lock on the key until the transaction ends, so two
 * transactions checking the same thing (a global code still free) run one after the other.
 */
export async function lockForKey(db: AppDatabase, key: string): Promise<void> {
  await db.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`);
}

/**
 * Holds a session advisory lock on the key on a connection of its own until `release` is called:
 * for work spanning many transactions. The database lets go of it the moment the process holding
 * it dies, so a lock that can be taken means nobody is at that work anymore. Null when it is held.
 */
export async function holdLockForKey(pool: Pool, key: string): Promise<HeldLock | null> {
  const client = await pool.connect();

  try {
    const result = await client.query<{ locked: boolean }>("select pg_try_advisory_lock(hashtext($1)) as locked", [key]);

    if (!result.rows[0]?.locked) {
      client.release();
      return null;
    }
  } catch (error) {
    client.release(true);
    throw error;
  }

  return {
    release: async () => {
      try {
        await client.query("select pg_advisory_unlock(hashtext($1))", [key]);
        client.release();
      } catch (error) {
        // A connection whose unlock failed is closed, which lets go of the lock as well.
        client.release(true);
        throw error;
      }
    },
  };
}
