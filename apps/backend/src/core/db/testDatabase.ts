// No imports: Jest's global setup loads this file without the `#core` aliases.

/**
 * Guards destructive test-db operations against non-test or non-local targets.
 *
 * @param databaseUrl Database URL to validate.
 */
export function assertSafeTestDatabaseUrl(databaseUrl: string): void {
  const url = new URL(databaseUrl);
  const databaseName = url.pathname.replace(/^\//, "");
  const normalizedHost = url.hostname.toLowerCase();
  const isLocalHost =
    normalizedHost === "127.0.0.1" ||
    normalizedHost === "localhost" ||
    normalizedHost === "db-test";
  const looksLikeTestDatabase = /(^|[_-])test([_-]|$)/i.test(databaseName);

  if (!looksLikeTestDatabase || !isLocalHost) {
    throw new Error(
      "Refusing test database operation for non-test DATABASE_URL.",
    );
  }
}

// tsr-skip: the integration tests' setup files require this file without Jest's module mapping
// (tests/setup/env.ts, integrationGlobal.ts), which tsr can't follow.
/**
 * The database of one Jest worker: the base test database's name with `_w<worker>`, cloned from
 * the run's template by the integration tests' global setup.
 */
export function workerDatabaseUrl(baseUrl: string, workerId: string | number): string {
  const url = new URL(baseUrl);

  url.pathname = `/${url.pathname.replace(/^\//, "")}_w${workerId}`;

  return url.toString();
}

// tsr-skip: see workerDatabaseUrl.
/** The template every worker database is cloned from: the base name with `_template`. */
export function templateDatabaseName(baseUrl: string): string {
  return `${new URL(baseUrl).pathname.replace(/^\//, "")}_template`;
}
