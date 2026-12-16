import { getEnv } from "#core/env";
import { runScript } from "#core/log/processErrors";
import { createScriptLogger } from "#core/log/scriptLogger";
import { buildApp } from "#src/app";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
} from "#src/modules/import-export/index";
import { defaultAppModules } from "#src/modules/index";

const logger = createScriptLogger();

const USAGE = `npm run official:release -- <command>
  release <ruleset code> --label <label> [--note <text>]   freezes the official content of the ruleset as a new version
  list [<ruleset code>]                                    releases, newest first
New campaigns take the newest release; campaigns holding an older one are offered the update (letter, push, mail).`;

function option(args: readonly string[], name: string): string | null {
  const index = args.indexOf(`--${name}`);
  const value = index >= 0 ? args[index + 1] : undefined;

  return value && !value.startsWith("--") ? value : null;
}

/**
 * The maintainers' tool to release a version of a ruleset's official package (the global rule
 * content fitting it) until the admin website takes it over. Builds the app's wiring, so the
 * update offers go out through the outbox.
 */
async function runOfficialRelease(): Promise<void> {
  const [command, target, ...rest] = process.argv.slice(2);
  const env = getEnv();
  let updates: ImportExportModuleDependencies["updates"] | undefined;
  const app = buildApp({
    env: { ...env, CONTENT_REINDEX_ON_START: false, DEFAULT_RULESETS_ON_START: false },
    logger,
    modules: [
      ...defaultAppModules,
      {
        name: "official-release-script",
        dependencies: ["import-export"],
        register: (_app, container) => {
          updates = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES).updates;
        },
      },
    ],
  });

  try {
    await app.ready();
    const service = updates as ImportExportModuleDependencies["updates"];

    switch (command) {
      case "release": {
        const label = option(rest, "label");

        if (!target || !label) throw new Error(USAGE);
        const release = await service.release({ rulesetCode: target, label, note: option(rest, "note"), actorId: null });

        logger.info({ releaseId: release.id, label: release.label, counts: release.counts, sizeBytes: release.sizeBytes }, "Official release ready");
        break;
      }
      case "list": {
        const releases = await service.listReleases(target ?? null);

        logger.info(
          {
            releases: releases.map((release) => ({
              id: release.id,
              ruleset: release.rulesetCode,
              label: release.label,
              status: release.status,
              readyAt: release.readyAt,
              sizeBytes: release.sizeBytes,
            })),
          },
          `${releases.length} release(s)`,
        );
        break;
      }
      default:
        throw new Error(USAGE);
    }
  } finally {
    await app.close();
  }
}

void runScript(logger, "official-release", runOfficialRelease);
