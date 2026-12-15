import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

import pino from "pino";

import { createLogger } from "#core/log/logger";
import { runScript } from "#core/log/processErrors";
import { appContainerOf } from "#src/app";
import { IMPORT_EXPORT_MODULE_DEPENDENCIES, type ImportExportModuleDependencies } from "#src/modules/import-export/index";
import { importGuideOf } from "#src/modules/import-export/imports/importGuide";
import { buildTestApp } from "#test/helpers/buildTestApp";

const logger = createLogger({ level: "info", pretty: false }, pino.destination(2));

/**
 * Writes what an import file may hold (record schema, fields naming content, the example
 * adventure per kind) to the given file. Built like the OpenAPI export, without a database; the
 * frontend shows it in the import drawer and on the public help page (`npm run api:types`).
 */
async function exportImportGuide(target: string): Promise<void> {
  const { app } = buildTestApp();

  try {
    await app.ready();
    const { imports } = appContainerOf(app).dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
    const path = resolve(process.cwd(), target);

    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(importGuideOf(imports), null, 2)}\n`);
    logger.info({ path }, "Import guide written");
  } finally {
    await app.close();
  }
}

void runScript(logger, "import-guide-export", async () => {
  const target = process.argv[2];

  if (!target) throw new Error("Name the file to write");
  await exportImportGuide(target);
});
