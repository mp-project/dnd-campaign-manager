// Jest's global setup runs once per run (and per CI shard), outside the test workers. Node loads
// it (transpiled to CommonJS) without Jest's module mapping: the `#core` aliases would point to
// `dist`, and relative ESM paths need an extension the `.ts` files don't have. So the two local
// files are required by their extensionless path; the types still come through the alias.
import path from "node:path";

import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

const { assertSafeTestDatabaseUrl } = require("../../src/core/db/testDatabase") as typeof import("#core/db/testDatabase");

// Fills in the test defaults (`TEST_DATABASE_URL` …) like the workers' setup file.
require("./env");

const migrationsFolder = path.resolve(__dirname, "../../drizzle/migrations");

/**
 * Builds the test database's schema once for the run: drops `public` and `drizzle`, applies every
 * migration (so an edited migration counts too) and makes user tags collision free. Each test then
 * only empties the tables (`tests/setup/integration.ts`).
 */
export default async function setupIntegrationDatabase(): Promise<void> {
  const databaseUrl = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? "";

  assertSafeTestDatabaseUrl(databaseUrl);

  const pool = new Pool({ connectionString: databaseUrl, max: 1 });

  try {
    await pool.query("DROP SCHEMA IF EXISTS public CASCADE");
    await pool.query("CREATE SCHEMA public");
    await pool.query("DROP SCHEMA IF EXISTS drizzle CASCADE");
    await pool.query("CREATE SCHEMA drizzle");
    await migrate(drizzle(pool), { migrationsFolder });

    // The column default draws a random six-digit tag, which the app never relies on
    // (`generateUniqueUserTag` checks for duplicates). Tests insert users without a tag thousands
    // of times per run, so random tags occasionally collide on the unique index and fail a test at
    // random. A sequence keeps the format and never repeats; owned by the column, so the per-test
    // `TRUNCATE … RESTART IDENTITY` starts it again.
    await pool.query(
      "CREATE SEQUENCE test_user_tag_seq START 900000 MAXVALUE 999999 OWNED BY users.user_tag",
    );
    await pool.query(
      `ALTER TABLE users ALTER COLUMN user_tag SET DEFAULT ('player#' || nextval('test_user_tag_seq')::text)`,
    );
  } finally {
    await pool.end();
  }
}
