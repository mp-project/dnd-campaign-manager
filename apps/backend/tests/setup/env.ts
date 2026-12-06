// Also loaded by the integration tests' global setup, outside Jest's module mapping: so no
// aliases and no extensions (see `integrationGlobal.ts`).
const { workerDatabaseUrl } = require("../../src/core/db/testDatabase") as typeof import("#core/db/testDatabase");

const defaults: Record<string, string> = {
  NODE_ENV: "test",
  HOST: "127.0.0.1",
  PORT: process.env.PORT ?? "5301",
  BACKEND_PUBLIC_BASE_URL:
    process.env.BACKEND_PUBLIC_BASE_URL ?? "http://api.localhost:5301",
  // Tests that check log lines give their own destination.
  LOG_LEVEL: "silent",
  CORS_ORIGIN: "http://app.localhost:5300",
  FRONTEND_ORIGIN: "http://app.localhost:5300",
};

for (const [key, value] of Object.entries(defaults)) {
  process.env[key] ??= value;
}

// Local load-test accounts are for development only (refused under NODE_ENV=test); a secret in the
// developer's `.env` must not stop the tests. Empty counts as not set, and dotenv keeps it.
process.env.LOAD_TEST_IDENTITY_SECRET = "";

// The configured test database and Redis are the base: kept once per process, because this file
// runs again for every test file of a worker.
process.env.TEST_DATABASE_BASE_URL ??=
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";
process.env.TEST_REDIS_BASE_URL ??= process.env.TEST_REDIS_URL ?? "redis://127.0.0.1:5331/1";

// Inside a Jest worker (also in band, as worker 1): its own database, cloned from the run's
// template by the global setup, and its own Redis database (index = worker id, never 0).
const workerId = process.env.JEST_WORKER_ID;

if (workerId) {
  const database = workerDatabaseUrl(process.env.TEST_DATABASE_BASE_URL, workerId);

  process.env.TEST_DATABASE_URL = database;
  process.env.DATABASE_URL = database;

  const redis = new URL(process.env.TEST_REDIS_BASE_URL);

  redis.pathname = `/${workerId}`;
  process.env.TEST_REDIS_URL = redis.toString();
} else {
  process.env.TEST_DATABASE_URL ??= process.env.TEST_DATABASE_BASE_URL;
  process.env.DATABASE_URL ??= process.env.TEST_DATABASE_BASE_URL;
  process.env.TEST_REDIS_URL ??= process.env.TEST_REDIS_BASE_URL;
}

export {};
