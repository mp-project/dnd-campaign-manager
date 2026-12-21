import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import type { RequestContext } from "#core/http/requestContext";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import {
  type DatasetImportReport,
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
} from "#src/modules/import-export/index";
import { createOfficialService } from "#src/modules/official/Setup";
import { SetUpOfficialLibraryUseCase } from "#src/modules/official/useCase/SetUpOfficialLibraryUseCase";
import { SetUpWorkbenchUseCase } from "#src/modules/official/useCase/SetUpWorkbenchUseCase";
import { RULESET_MODULE_DEPENDENCIES, type RulesetModuleDependencies } from "#src/modules/ruleset/index";
import { USERS_MODULE_DEPENDENCIES, type UsersModuleDependencies } from "#src/modules/users/index";

/** Where a dataset goes: official places are set up when missing, the others must exist. */
export type ContentImportTarget =
  | { kind: "workbench"; rulesetCode: string }
  | { kind: "officialLibrary" }
  | { kind: "library" }
  | { kind: "campaign"; campaignId: string };

export type ContentImportRequest = {
  email: string;
  target: ContentImportTarget;
  files: readonly string[];
  overwrite: boolean;
  check: boolean;
  progress(file: string, done: number, total: number): void;
  done(file: string, report: DatasetImportReport): void;
};

/** Imports dataset files one after another into one place, as one account (created and changed by it). */
export type ContentImporter = (request: ContentImportRequest) => Promise<void>;

function createContentImporter(container: AppContainer): ContentImporter {
  const users = container.dependencies.require<UsersModuleDependencies>(USERS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const rulesets = container.dependencies.require<RulesetModuleDependencies>(RULESET_MODULE_DEPENDENCIES);
  const { datasets } = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  const official = createOfficialService(container);

  const placeOf = async (context: RequestContext & { actorId: string }, target: ContentImportTarget, check: boolean): Promise<string | null> => {
    if (target.kind === "campaign") return target.campaignId;
    if (target.kind === "library") {
      const library = await campaigns.service.findLibraryOf(context.actorId);

      if (!library) throw new Error("The account has no library yet: open the library in the app once");
      return library.id;
    }
    official.assertAdministrator(context);
    if (target.kind === "officialLibrary") {
      if (check) return (await official.library())?.id ?? null;
      return (await new SetUpOfficialLibraryUseCase(official).execute(context)).library.id;
    }
    const [ruleset] = await rulesets.service.listSummaries(container.db, { code: target.rulesetCode });

    if (!ruleset) throw new Error(`There is no ruleset with the code ${target.rulesetCode}`);
    const workbench = await official.workbenchOf(ruleset.id);

    if (workbench || check) return workbench?.id ?? null;
    return (await new SetUpWorkbenchUseCase(official).execute(context, { rulesetId: ruleset.id })).campaignId;
  };

  return async ({ email, target, files, overwrite, check, progress, done }) => {
    const user = await users.service.getOneBy({ email });

    if (!user || user.status !== "ACTIVE") throw new Error("There is no active account with this address");
    const context = { actorId: user.id, systemRole: user.systemRole };
    const campaignId = await placeOf(context, target, check);

    for (const path of files) {
      done(
        path,
        await datasets.import({ path, context, campaignId, overwrite, check, progress: (count, total) => progress(path, count, total) }),
      );
    }
  };
}

/** A module that only hands out the importer once every other module is registered (`src/jobs/importContent.ts`). */
export function createContentImportModule(modules: readonly AppModule[], onReady: (importer: ContentImporter) => void): AppModule {
  return {
    name: "content-import",
    dependencies: modules.map((module) => module.name),
    register: (_app, container) => onReady(createContentImporter(container)),
  };
}
