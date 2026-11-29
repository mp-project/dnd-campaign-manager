import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import { fileURLToPath } from "node:url";

import { createDrizzleDb, createPgPool } from "#core/db/pool";
import { getEnv } from "#core/env";
import { runScript } from "#core/log/processErrors";
import { createScriptLogger } from "#core/log/scriptLogger";
import { warnMissingIntegrations } from "#core/runtime/integrations";
import { createStoragePortFromEnv } from "#core/storage/index";
import { MediaRepository } from "#src/modules/media/domain/repository/MediaRepository";
import { MediaCleanupService } from "#src/modules/media/service/MediaCleanupService";

const logger = createScriptLogger();

/** Repairs what interrupted uploads and deletions leave behind; meant for a regular schedule. */
async function runCleanup(): Promise<void> {
  const env = getEnv();
  const storage = createStoragePortFromEnv(env);

  // Without S3 no file or upload was ever stored; a run would only fail every night.
  if (storage.driver === "unavailable") {
    warnMissingIntegrations(logger, env, ["storage"]);
    logEvent(LOG_EVENTS.job.skipped, { name: "media.cleanup", reason: "storageNotConfigured" }, { logger });
    return;
  }

  const pool = createPgPool(env.DATABASE_URL);

  try {
    const cleanup = new MediaCleanupService(
      createDrizzleDb(pool),
      new MediaRepository(),
      storage,
      logger,
    );

    logEvent(LOG_EVENTS.media.cleanupCompleted, await cleanup.run(), { logger });
  } finally {
    await pool.end();
  }
}

const isInvokedDirectly = process.argv[1]
  ? fileURLToPath(import.meta.url) === process.argv[1]
  : false;

if (isInvokedDirectly) {
  void runScript(logger, "media-cleanup", runCleanup);
}
