import { getEnv } from "#core/env";
import { runScript } from "#core/log/processErrors";
import { createScriptLogger } from "#core/log/scriptLogger";
import { buildApp } from "#src/app";
import { defaultAppModules } from "#src/modules/index";
import {
  MARKETPLACE_MODULE_DEPENDENCIES,
  type MarketplaceModuleDependencies,
} from "#src/modules/marketplace/index";

const logger = createScriptLogger();

const USAGE = `npm run marketplace:review -- <command>
  list                                   versions waiting for a decision
  show <package id>                      a package with every version and its reports
  approve <version id> [--note <text>]   others see and adopt it
  reject <version id> --reason <text> [--note <text>]
  revoke <version id> --reason <text>    takes an approval back
  lock <package id> --reason <text>      hides a package from everybody but its author
  unlock <package id>
  reports [--all]                        open reports (or every one)
  resolve <report id>                    marks a report as looked at
The reason reaches the author (letter, push, mail); the note stays with the reviewers.`;

function option(args: readonly string[], name: string): string | null {
  const index = args.indexOf(`--${name}`);
  const value = index >= 0 ? args[index + 1] : undefined;

  return value && !value.startsWith("--") ? value : null;
}

function required(value: string | null | undefined, what: string): string {
  if (!value) throw new Error(`Missing ${what}.\n${USAGE}`);
  return value;
}

/**
 * The reviewers' tool until the admin website takes the review over: lists what waits, approves,
 * rejects, revokes, locks and handles reports. Builds the app's wiring, so the author's letters
 * go out through the outbox like any decision.
 */
async function runMarketplaceReview(): Promise<void> {
  const [command, target, ...rest] = process.argv.slice(2);
  const env = getEnv();
  let review: MarketplaceModuleDependencies["review"] | undefined;
  const app = buildApp({
    env: { ...env, CONTENT_REINDEX_ON_START: false, DEFAULT_RULESETS_ON_START: false },
    logger,
    modules: [
      ...defaultAppModules,
      {
        name: "marketplace-review-script",
        dependencies: ["marketplace"],
        register: (_app, container) => {
          review = container.dependencies.require<MarketplaceModuleDependencies>(MARKETPLACE_MODULE_DEPENDENCIES).review;
        },
      },
    ],
  });

  try {
    await app.ready();
    const service = review as MarketplaceModuleDependencies["review"];
    const now = new Date();
    const args = target ? [target, ...rest] : rest;

    switch (command) {
      case "list": {
        const waiting = await service.listInReview();

        logger.info(
          {
            versions: waiting.map(({ version, package: row }) => ({
              versionId: version.id,
              packageId: row.id,
              kind: row.kind,
              title: version.title,
              label: version.label,
              language: version.language,
              sizeBytes: version.sizeBytes,
              submittedAt: version.submittedAt.toISOString(),
            })),
          },
          `${waiting.length} version(s) waiting for a decision`,
        );
        break;
      }
      case "show": {
        const { row, versions, reports } = await service.show(required(target, "package id"));

        logger.info(
          {
            package: { ...row, lockReason: row.lockReason },
            versions: versions.map((version) => ({
              id: version.id,
              label: version.label,
              status: version.status,
              title: version.title,
              summary: version.summary,
              description: version.description,
              contents: version.contents,
              reviewReason: version.reviewReason,
              reviewNote: version.reviewNote,
            })),
            reports,
          },
          `Package ${row.id}`,
        );
        break;
      }
      case "approve":
        await service.approve(required(target, "version id"), option(args, "note"), now);
        logger.info({ versionId: target }, "Version approved");
        break;
      case "reject":
        await service.reject(required(target, "version id"), required(option(args, "reason"), "--reason"), option(args, "note"), now);
        logger.info({ versionId: target }, "Version rejected");
        break;
      case "revoke":
        await service.revoke(required(target, "version id"), required(option(args, "reason"), "--reason"), now);
        logger.info({ versionId: target }, "Approval revoked");
        break;
      case "lock":
        await service.setLocked(required(target, "package id"), required(option(args, "reason"), "--reason"), now);
        logger.info({ packageId: target }, "Package locked");
        break;
      case "unlock":
        await service.setLocked(required(target, "package id"), null, now);
        logger.info({ packageId: target }, "Package unlocked");
        break;
      case "reports": {
        const reports = await service.listReports(args.includes("--all"));

        logger.info({ reports }, `${reports.length} report(s)`);
        break;
      }
      case "resolve":
        await service.resolveReport(required(target, "report id"), now);
        logger.info({ reportId: target }, "Report resolved");
        break;
      default:
        throw new Error(USAGE);
    }
  } finally {
    await app.close();
  }
}

void runScript(logger, "marketplace-review", runMarketplaceReview);
