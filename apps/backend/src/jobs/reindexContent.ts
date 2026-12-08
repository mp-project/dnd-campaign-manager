import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import { fileURLToPath } from "node:url";

import type { PublicService } from "#core/app/publicService";
import { getEnv } from "#core/env";
import { runScript } from "#core/log/processErrors";
import { createScriptLogger } from "#core/log/scriptLogger";
import { buildApp } from "#src/app";
import { createContentReindexModule } from "#src/modules/assets/contentReindex";
import type { AssetsService } from "#src/modules/assets/service/AssetsService";
import { defaultAppModules } from "#src/modules/index";

const logger = createScriptLogger();

/**
 * Brings `asset_references` up to date before the API starts (deploy init container `reindex`,
 * after the migrations): rebuilds it in batches when the stored index version is older than the
 * code's, else does nothing. `--force` rebuilds it anyway, e.g. when it might be out of step
 * (`npm run content:reindex`). Safe to run at any time; each batch is its own transaction.
 *
 * The content types are registered by the modules, so the job builds the app's wiring (without
 * serving requests and without the app's own start-up work).
 */
async function runReindex(): Promise<void> {
  const force = process.argv.includes("--force");
  let assets: PublicService<AssetsService> | undefined;
  const app = buildApp({
    env: { ...getEnv(), CONTENT_REINDEX_ON_START: false, DEFAULT_RULESETS_ON_START: false },
    logger,
    modules: [
      ...defaultAppModules,
      createContentReindexModule(defaultAppModules, (service) => {
        assets = service;
      }),
    ],
  });

  try {
    await app.ready();

    const service = assets as PublicService<AssetsService>;

    if (force) {
      logger.info({ count: await service.rebuildReferences() }, "Content references rebuilt");
    } else if (await service.ensureReferenceIndex()) {
      logEvent(LOG_EVENTS.system.contentReindexed, {}, { logger });
    }
  } finally {
    await app.close();
  }
}

const isInvokedDirectly = process.argv[1]
  ? fileURLToPath(import.meta.url) === process.argv[1]
  : false;

if (isInvokedDirectly) {
  void runScript(logger, "content-reindex", runReindex);
}
