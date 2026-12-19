import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { getEnv } from "#core/env";
import { createLogger, loggerSettingsFromEnv } from "#core/log/logger";
import { runScript } from "#core/log/processErrors";
import { buildApp } from "#src/app";
import type { DatasetImportReport } from "#src/modules/import-export/index";
import { defaultAppModules } from "#src/modules/index";
import { type ContentImporter, type ContentImportTarget, createContentImportModule } from "#src/modules/official/contentImport";

const USAGE = `Usage: npm run content:import -- --user <address> <target> [--check] [--overwrite] <file> [<file> …]

Imports files in the export format (.zip or .json) and updates what an earlier run brought.

  --user <address>       account the content is created and changed by
  --workbench <code>     the official workbench of a ruleset (e.g. DND_5E_2014); set up when missing
  --official-library     the official library; set up when missing
  --library              the account's own library
  --campaign <id>        a campaign the account leads or edits
  --check                only say what would happen
  --overwrite            also write over content changed or deleted in the app`;

const write = (text: string) => process.stdout.write(`${text}\n`);
const logger = createLogger({ ...loggerSettingsFromEnv(getEnv()), level: "warn" });

/** What the command line asks for, or null when it doesn't name an account, one place and a file. */
function readArguments() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      user: { type: "string" },
      workbench: { type: "string" },
      "official-library": { type: "boolean" },
      library: { type: "boolean" },
      campaign: { type: "string" },
      check: { type: "boolean", default: false },
      overwrite: { type: "boolean", default: false },
    },
  });
  const targets: ContentImportTarget[] = [
    ...(values.workbench ? [{ kind: "workbench" as const, rulesetCode: values.workbench }] : []),
    ...(values["official-library"] ? [{ kind: "officialLibrary" as const }] : []),
    ...(values.library ? [{ kind: "library" as const }] : []),
    ...(values.campaign ? [{ kind: "campaign" as const, campaignId: values.campaign }] : []),
  ];
  const [target] = targets;

  if (!values.user || !target || targets.length > 1 || positionals.length === 0) return null;

  return {
    email: values.user,
    target,
    files: positionals.map((file) => resolve(process.env.INIT_CWD ?? process.cwd(), file)),
    check: values.check,
    overwrite: values.overwrite,
  };
}

function printReport(file: string, report: DatasetImportReport, check: boolean): void {
  const line = (entry: { file: string; name: string }, note = "") => write(`    ${entry.file}: ${entry.name}${note ? ` (${note})` : ""}`);
  const issues = (entry: { issues: { path: string; code: string }[] }) => entry.issues.map((issue) => `${issue.code} ${issue.path}`).join(", ");

  write(`\n${file}${check ? " (check only, nothing written)" : ""}`);
  write(`  created ${report.created.length}, updated ${report.updated.length}, unchanged ${report.unchanged.length}, kept ${report.kept.length}, failed ${report.failed.length}, files stored ${report.mediaFiles}`);
  if (report.kept.length > 0) {
    write("  Kept as they are in the app (--overwrite writes over all but archived ones):");
    for (const entry of report.kept) line(entry, [entry.reason.toLowerCase(), ...entry.fields].join(" "));
  }
  if (report.failed.length > 0) {
    write("  Failed or incomplete:");
    for (const entry of report.failed) line(entry, [entry.error, issues(entry)].filter(Boolean).join("; "));
  }
  if (report.notes.length > 0) {
    write("  Written with something missing:");
    for (const entry of report.notes) line(entry, issues(entry));
  }
}

/**
 * Imports content from files on this machine and updates it on later runs (`npm run content:import`):
 * builds the app's wiring without serving requests and writes through the modules' use cases as
 * the named account. Pictures' variants and other follow-up work is done by the running worker.
 */
async function runContentImport(): Promise<void> {
  const request = readArguments();

  if (!request) {
    write(USAGE);
    process.exitCode = 1;
    return;
  }
  let importer: ContentImporter | undefined;
  const app = buildApp({
    env: { ...getEnv(), CONTENT_REINDEX_ON_START: false, DEFAULT_RULESETS_ON_START: false },
    logger,
    modules: [
      ...defaultAppModules,
      createContentImportModule(defaultAppModules, (ready) => {
        importer = ready;
      }),
    ],
  });
  let failed = 0;

  try {
    await app.ready();
    await (importer as ContentImporter)({
      ...request,
      progress: (_file, done, total) => {
        if (done % 100 === 0 || done === total) write(`  ${done}/${total}`);
      },
      done: (file, report) => {
        failed += report.failed.length;
        printReport(file, report, request.check);
      },
    });
  } finally {
    await app.close();
  }
  if (failed > 0) process.exitCode = 1;
}

const isInvokedDirectly = process.argv[1] ? fileURLToPath(import.meta.url) === process.argv[1] : false;

if (isInvokedDirectly) {
  void runScript(logger, "content-import", runContentImport);
}
