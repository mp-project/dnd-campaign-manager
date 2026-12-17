import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { IMPORT_EXPORT_MODULE_DEPENDENCIES, type ImportExportModuleDependencies } from "#src/modules/import-export/index";
import { CreateOfficialRulesetController } from "#src/modules/official/http/controller/CreateOfficialRulesetController";
import { DeleteOfficialRulesetController } from "#src/modules/official/http/controller/DeleteOfficialRulesetController";
import { UpdateOfficialRulesetController } from "#src/modules/official/http/controller/UpdateOfficialRulesetController";
import { CreateOfficialReleaseController } from "#src/modules/official/http/controller/CreateOfficialReleaseController";
import { GetOfficialChangesController } from "#src/modules/official/http/controller/GetOfficialChangesController";
import { GetOfficialReleaseFileController } from "#src/modules/official/http/controller/GetOfficialReleaseFileController";
import { ListOfficialReleasesController } from "#src/modules/official/http/controller/ListOfficialReleasesController";
import { ListOfficialRulesetsController } from "#src/modules/official/http/controller/ListOfficialRulesetsController";
import { SetUpWorkbenchController } from "#src/modules/official/http/controller/SetUpWorkbenchController";
import { registerOfficialRoutes } from "#src/modules/official/http/routes/v1/OfficialRoutes";
import { officialPermissionDefinitions } from "#src/modules/official/permissions/OfficialPermissions";
import { OfficialService } from "#src/modules/official/service/OfficialService";
import { CreateOfficialRulesetUseCase } from "#src/modules/official/useCase/CreateOfficialRulesetUseCase";
import { DeleteOfficialRulesetUseCase } from "#src/modules/official/useCase/DeleteOfficialRulesetUseCase";
import { UpdateOfficialRulesetUseCase } from "#src/modules/official/useCase/UpdateOfficialRulesetUseCase";
import { CreateOfficialReleaseUseCase } from "#src/modules/official/useCase/CreateOfficialReleaseUseCase";
import { GetOfficialChangesUseCase } from "#src/modules/official/useCase/GetOfficialChangesUseCase";
import { GetOfficialReleaseFileUseCase } from "#src/modules/official/useCase/GetOfficialReleaseFileUseCase";
import { ListOfficialReleasesUseCase } from "#src/modules/official/useCase/ListOfficialReleasesUseCase";
import { ListOfficialRulesetsUseCase } from "#src/modules/official/useCase/ListOfficialRulesetsUseCase";
import { SetUpWorkbenchUseCase } from "#src/modules/official/useCase/SetUpWorkbenchUseCase";
import { RULESET_MODULE_DEPENDENCIES, type RulesetModuleDependencies } from "#src/modules/ruleset/index";
import { USERS_MODULE_DEPENDENCIES, type UsersModuleDependencies } from "#src/modules/users/index";

/**
 * The official content, kept by administrators in the app: one workbench per ruleset (a campaign
 * of the system account that the app never lists) and the official versions built from it.
 */
async function registerOfficialModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("official", officialPermissionDefinitions);

  const service = new OfficialService(
    container.db,
    container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES),
    container.dependencies.require<RulesetModuleDependencies>(RULESET_MODULE_DEPENDENCIES),
    container.dependencies.require<UsersModuleDependencies>(USERS_MODULE_DEPENDENCIES),
    container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES).updates,
  );

  app.register(async (officialApp) => {
    registerOfficialRoutes(officialApp, {
      listOfficialRulesets: new ListOfficialRulesetsController(new ListOfficialRulesetsUseCase(service)),
      setUpWorkbench: new SetUpWorkbenchController(new SetUpWorkbenchUseCase(service)),
      listOfficialReleases: new ListOfficialReleasesController(new ListOfficialReleasesUseCase(service)),
      createOfficialRelease: new CreateOfficialReleaseController(new CreateOfficialReleaseUseCase(service)),
      getOfficialChanges: new GetOfficialChangesController(new GetOfficialChangesUseCase(service)),
      getOfficialReleaseFile: new GetOfficialReleaseFileController(new GetOfficialReleaseFileUseCase(service)),
      createOfficialRuleset: new CreateOfficialRulesetController(new CreateOfficialRulesetUseCase(service)),
      updateOfficialRuleset: new UpdateOfficialRulesetController(new UpdateOfficialRulesetUseCase(service)),
      deleteOfficialRuleset: new DeleteOfficialRulesetController(new DeleteOfficialRulesetUseCase(service)),
    });
  });
}

export const officialModule: AppModule = {
  name: "official",
  dependencies: ["system", "auth", "users", "ruleset", "campaigns", "import-export"],
  register: registerOfficialModule,
};
