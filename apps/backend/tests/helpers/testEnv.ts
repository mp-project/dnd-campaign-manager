import type { AppEnv } from "#core/env";

export function createTestEnv(overrides: Partial<AppEnv> = {}): AppEnv {
  const testDatabaseUrl =
    process.env.TEST_DATABASE_URL ??
    "postgres://postgres:postgres@127.0.0.1:5321/dnd_campaign_manager_test";

  return {
    NODE_ENV: "test",
    HOST: "127.0.0.1",
    PORT: 5301,
    BACKEND_PUBLIC_BASE_URL:
      process.env.BACKEND_PUBLIC_BASE_URL ?? "http://api.localhost:5301",
    DATABASE_URL: testDatabaseUrl,
    TEST_DATABASE_URL: testDatabaseUrl,
    MAIL_DRIVER: "noop",
    MAIL_FROM_ADDRESS: "no-reply@example.test",
    MAIL_FROM_NAME: "DnD Test",
    MAIL_SMTP_HOST: "127.0.0.1",
    MAIL_SMTP_PORT: 5350,
    MAIL_SMTP_SECURE: false,
    CLAMAV_PORT: 3310,
    LOG_LEVEL: "silent",
    LOG_PRETTY: false,
    LOG_REQUESTS: false,
    LOG_EXPORT_LEVEL: "info",
    OTEL_SDK_DISABLED: false,
    SENTRY_LOG_LEVEL: "info",
    DEFAULT_RULESETS_ON_START: false,
    CONTENT_REINDEX_ON_START: false,
    REALTIME_PORT: 5302,
    CORS_ORIGIN: "http://app.localhost:5300",
    FRONTEND_ORIGIN: "http://app.localhost:5300",
    STORAGE_DRIVER: "local",
    STORAGE_LOCAL_ROOT: "var/storage-test",
    STORAGE_ALLOWED_MIME_TYPES:
      "image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,audio/mpeg,audio/wav,audio/ogg,video/mp4,video/webm",
    STORAGE_DOWNLOAD_URL_TTL_SECONDS: 900,
    STORAGE_S3_REGION: "us-east-1",
    STORAGE_S3_FORCE_PATH_STYLE: false,
    STORAGE_S3_AUTO_BOOTSTRAP: false,
    ...overrides,
  };
}
