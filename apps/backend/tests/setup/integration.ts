import { createPgPool, resetTestDatabase } from "#core/db/pool";
import { clearTestCaches } from "#test/helpers/buildTestApp";

// The schema is built once per run (`tests/setup/integrationGlobal.ts`); every test starts with
// empty tables and caches. A test that changes the schema itself (a trigger, a table of its own)
// must undo that or create it idempotently.
const databaseUrl = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? "";
const pool = createPgPool(databaseUrl);

beforeEach(async () => {
  await resetTestDatabase(pool, databaseUrl);
  clearTestCaches();
});

afterAll(async () => {
  await pool.end();
});
