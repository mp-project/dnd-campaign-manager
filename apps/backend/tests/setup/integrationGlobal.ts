// Jest's global setup runs once per run (and per CI shard), outside the test workers. Node loads
// it (transpiled to CommonJS) without Jest's module mapping: the `#core` aliases would point to
// `dist`, and relative ESM paths need an extension the `.ts` files don't have. So the local files
// are required by their extensionless path; the types still come through the alias.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";

const { assertSafeTestDatabaseUrl, templateDatabaseName, workerDatabaseUrl } =
  require("../../src/core/db/testDatabase") as typeof import("#core/db/testDatabase");

// Fills in the test defaults (`TEST_DATABASE_BASE_URL` …) like the workers' setup file.
require("./env");

const migrationsFolder = path.resolve(__dirname, "../../drizzle/migrations");

/** Raise when the template is built differently (beyond the migrations), so it is built again. */
const TEMPLATE_SETUP_VERSION = 1;

/** The migrations (SQL and journal) and the setup version: the template's fingerprint. */
function templateFingerprint(): string {
  const hash = createHash("sha256").update(`setup:${TEMPLATE_SETUP_VERSION}`);
  const files = [
    ...readdirSync(migrationsFolder).filter((file) => file.endsWith(".sql")).sort(),
    "meta/_journal.json",
  ];

  for (const file of files) {
    hash.update(file).update(readFileSync(path.join(migrationsFolder, file)));
  }

  return hash.digest("hex");
}

function quoted(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

async function withClient<T>(url: string, work: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: url });

  await client.connect();

  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

/** Migrates the template and makes user tags collision free. */
async function buildTemplate(url: string): Promise<void> {
  await withClient(url, async (client) => {
    await migrate(drizzle(client), { migrationsFolder });

    // The column default draws a random six-digit tag, which the app never relies on
    // (`generateUniqueUserTag` checks for duplicates). Tests insert users without a tag thousands
    // of times per run, so random tags occasionally collide on the unique index and fail a test
    // at random. A sequence keeps the format and never repeats; owned by the column, so the
    // per-test `TRUNCATE … RESTART IDENTITY` starts it again.
    await client.query(
      "CREATE SEQUENCE test_user_tag_seq START 900000 MAXVALUE 999999 OWNED BY users.user_tag",
    );
    await client.query(
      `ALTER TABLE users ALTER COLUMN user_tag SET DEFAULT ('player#' || nextval('test_user_tag_seq')::text)`,
    );
  });
}

/**
 * One database per Jest worker: migrates a template database once (again only when the
 * migrations changed) and clones it for every worker (`<test db>_w<n>`, `STRATEGY FILE_COPY`), so
 * workers run in parallel without seeing each other's rows. Each test then only empties its
 * worker's tables (`tests/setup/integration.ts`).
 */
export default async function setupIntegrationDatabases(globalConfig: {
  maxWorkers: number;
}): Promise<void> {
  const baseUrl = process.env.TEST_DATABASE_BASE_URL ?? "";

  assertSafeTestDatabaseUrl(baseUrl);

  const template = templateDatabaseName(baseUrl);
  const templateUrl = new URL(baseUrl);

  templateUrl.pathname = `/${template}`;
  assertSafeTestDatabaseUrl(templateUrl.toString());

  const fingerprint = templateFingerprint();
  const workers = Array.from({ length: Math.max(1, globalConfig.maxWorkers) }, (_, index) =>
    workerDatabaseUrl(baseUrl, index + 1),
  );

  workers.forEach(assertSafeTestDatabaseUrl);

  // Connected to the base test database (it exists: the compose service or CI creates it).
  await withClient(baseUrl, async (admin) => {
    const current = await admin.query<{ fingerprint: string | null }>(
      `select shobj_description(oid, 'pg_database') as fingerprint from pg_database where datname = $1`,
      [template],
    );

    if (current.rows[0]?.fingerprint !== fingerprint) {
      await admin.query(`DROP DATABASE IF EXISTS ${quoted(template)} WITH (FORCE)`);
      await admin.query(`CREATE DATABASE ${quoted(template)}`);
      await buildTemplate(templateUrl.toString());
      // Stored last, so a template whose build failed is built again next time.
      await admin.query(`COMMENT ON DATABASE ${quoted(template)} IS '${fingerprint}'`);
    }

    for (const workerUrl of workers) {
      const worker = new URL(workerUrl).pathname.replace(/^\//, "");

      await admin.query(`DROP DATABASE IF EXISTS ${quoted(worker)} WITH (FORCE)`);
      await admin.query(
        `CREATE DATABASE ${quoted(worker)} TEMPLATE ${quoted(template)} STRATEGY FILE_COPY`,
      );
    }
  });
}
