import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { CampaignExportsRepository } from "#src/modules/import-export/domain/repository/CampaignExportsRepository";
import { BuildCampaignExportHandler } from "#src/modules/import-export/events/BuildCampaignExportHandler";
import { CampaignExports } from "#src/modules/import-export/exports/CampaignExports";
import { CreateCampaignExportController } from "#src/modules/import-export/http/controller/CreateCampaignExportController";
import { GetCampaignExportController } from "#src/modules/import-export/http/controller/GetCampaignExportController";
import { GetCampaignExportFileController } from "#src/modules/import-export/http/controller/GetCampaignExportFileController";
import { GetCampaignExportLinkController } from "#src/modules/import-export/http/controller/GetCampaignExportLinkController";
import { ListCampaignExportsController } from "#src/modules/import-export/http/controller/ListCampaignExportsController";
import { registerCampaignExportsRoutes } from "#src/modules/import-export/http/routes/v1/CampaignExportsRoutes";
import { importExportPermissionDefinitions } from "#src/modules/import-export/permissions/ImportExportPermissions";
import { campaignExportsPurge } from "#src/modules/import-export/purge/campaignExportsPurge";
import { CampaignExportBuilder } from "#src/modules/import-export/service/CampaignExportBuilder";
import { CampaignExportsService } from "#src/modules/import-export/service/CampaignExportsService";
import { CreateCampaignExportUseCase } from "#src/modules/import-export/useCase/CreateCampaignExportUseCase";
import { GetCampaignExportFileUseCase } from "#src/modules/import-export/useCase/GetCampaignExportFileUseCase";
import { GetCampaignExportLinkUseCase } from "#src/modules/import-export/useCase/GetCampaignExportLinkUseCase";
import { GetCampaignExportUseCase } from "#src/modules/import-export/useCase/GetCampaignExportUseCase";
import { ListCampaignExportsUseCase } from "#src/modules/import-export/useCase/ListCampaignExportsUseCase";
import { RULESET_MODULE_DEPENDENCIES, type RulesetModuleDependencies } from "#src/modules/ruleset/index";

export const IMPORT_EXPORT_MODULE_DEPENDENCIES = "import-export.module.dependencies";

/**
 * For every module with rows of a campaign: register what it contributes to an export (files,
 * parts of the content's asset, media files, global references) or which tables stay out and why.
 */
export type ImportExportModuleDependencies = {
  exports: CampaignExports;
};

/** Cleanup of exports past their week and of builds that never finished. */
const EXPORT_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

async function registerImportExportModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("import-export", importExportPermissionDefinitions);

  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const rulesets = container.dependencies.require<RulesetModuleDependencies>(RULESET_MODULE_DEPENDENCIES);
  const storage = container.ports.storagePort;
  const exports = new CampaignExports();
  const service = new CampaignExportsService(
    container.db,
    container.transactionManager,
    new CampaignExportsRepository(),
    new CampaignExportBuilder(exports, storage),
    storage,
    container.ports.realtime,
    container.ports.eventBus,
    campaigns.service,
    rulesets.service,
    { downloadUrlTtlSeconds: container.config.STORAGE_DOWNLOAD_URL_TTL_SECONDS },
  );

  exports.exclude({
    module: "import-export",
    tables: ["campaign_exports"],
    reason: "Export jobs themselves, no content",
  });
  // Tables of modules below this one (they can't depend on it): who plays, and what the system notes.
  exports.exclude({
    module: "campaigns",
    tables: ["campaign_memberships", "kept_campaigns"],
    reason: "Members and the owner's plan choice belong to this campaign's people",
  });
  exports.exclude({ module: "campaigns", tables: ["campaign_runtime_state"], reason: "Technical state of the campaign" });
  exports.exclude({ module: "history", tables: ["entity_change_events"], reason: "The history stays with the campaign" });
  exports.exclude({ module: "events", tables: ["event_outbox"], reason: "Messages still to deliver, no content" });
  exports.exclude({ module: "notifications", tables: ["notifications"], reason: "Letters to accounts" });
  container.ports.eventBus.register(new BuildCampaignExportHandler(service));
  container.schedules.register({
    name: "import-export.exports.cleanup",
    intervalMs: EXPORT_CLEANUP_INTERVAL_MS,
    run: (now) => service.cleanup(now),
  });
  campaigns.purge.register({ module: "import-export", purge: campaignExportsPurge(storage) });
  container.dependencies.set<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES, { exports });

  app.register(async (exportApp) => {
    registerCampaignExportsRoutes(exportApp, {
      createCampaignExportController: new CreateCampaignExportController(
        new CreateCampaignExportUseCase(service, campaigns.service),
      ),
      listCampaignExportsController: new ListCampaignExportsController(new ListCampaignExportsUseCase(service)),
      getCampaignExportController: new GetCampaignExportController(new GetCampaignExportUseCase(service)),
      getCampaignExportLinkController: new GetCampaignExportLinkController(new GetCampaignExportLinkUseCase(service)),
      getCampaignExportFileController: new GetCampaignExportFileController(new GetCampaignExportFileUseCase(service)),
    });
  });
}

/**
 * Campaigns as files: exports of a whole campaign as ZIP (built by the worker, kept a week). Imports
 * follow. Modules register their part of an export through `ImportExportModuleDependencies`.
 */
export const importExportModule: AppModule = {
  name: "import-export",
  dependencies: ["system", "auth", "campaigns", "ruleset"],
  register: registerImportExportModule,
};
