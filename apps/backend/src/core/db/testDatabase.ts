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
