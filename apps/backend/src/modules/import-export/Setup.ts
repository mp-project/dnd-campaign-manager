import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import type { AppDatabase } from "#core/db/pool";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { CampaignExportsRepository } from "#src/modules/import-export/domain/repository/CampaignExportsRepository";
import { BuildCampaignExportHandler } from "#src/modules/import-export/events/BuildCampaignExportHandler";
import { CampaignExports } from "#src/modules/import-export/exports/CampaignExports";
import type { ImportArchive } from "#src/modules/import-export/imports/ImportArchive";
import { DeleteCampaignExportController } from "#src/modules/import-export/http/controller/DeleteCampaignExportController";
import { CreateCampaignExportController } from "#src/modules/import-export/http/controller/CreateCampaignExportController";
import { GetCampaignExportController } from "#src/modules/import-export/http/controller/GetCampaignExportController";
import { GetCampaignExportFileController } from "#src/modules/import-export/http/controller/GetCampaignExportFileController";
import { GetCampaignExportLinkController } from "#src/modules/import-export/http/controller/GetCampaignExportLinkController";
import { ListCampaignExportsController } from "#src/modules/import-export/http/controller/ListCampaignExportsController";
import { PreviewCampaignExportController } from "#src/modules/import-export/http/controller/PreviewCampaignExportController";
import { registerCampaignExportsRoutes } from "#src/modules/import-export/http/routes/v1/CampaignExportsRoutes";
import { importExportPermissionDefinitions } from "#src/modules/import-export/permissions/ImportExportPermissions";
import { CampaignImportsRepository } from "#src/modules/import-export/domain/repository/CampaignImportsRepository";
import { ApplyCampaignImportHandler } from "#src/modules/import-export/events/ApplyCampaignImportHandler";
import { CheckCampaignImportHandler } from "#src/modules/import-export/events/CheckCampaignImportHandler";
import { CompleteCampaignImportUploadController } from "#src/modules/import-export/http/controller/CompleteCampaignImportUploadController";
import { ConfirmCampaignImportController } from "#src/modules/import-export/http/controller/ConfirmCampaignImportController";
import { CreateCampaignImportController } from "#src/modules/import-export/http/controller/CreateCampaignImportController";
import { DeleteCampaignImportController } from "#src/modules/import-export/http/controller/DeleteCampaignImportController";
import { GetCampaignImportController } from "#src/modules/import-export/http/controller/GetCampaignImportController";
import { GetCampaignImportTemplateController } from "#src/modules/import-export/http/controller/GetCampaignImportTemplateController";
import { ListCampaignImportsController } from "#src/modules/import-export/http/controller/ListCampaignImportsController";
import { ListCampaignImportTypesController } from "#src/modules/import-export/http/controller/ListCampaignImportTypesController";
import { UploadCampaignImportPartController } from "#src/modules/import-export/http/controller/UploadCampaignImportPartController";
import { CreateOwnCampaignImportController } from "#src/modules/import-export/http/controller/CreateOwnCampaignImportController";
import { CreateOwnCampaignImportUseCase } from "#src/modules/import-export/useCase/CreateOwnCampaignImportUseCase";
import { ListOwnCampaignImportsController } from "#src/modules/import-export/http/controller/ListOwnCampaignImportsController";
import { ListOwnCampaignImportsUseCase } from "#src/modules/import-export/useCase/ListOwnCampaignImportsUseCase";
import { GetOwnCampaignImportController } from "#src/modules/import-export/http/controller/GetOwnCampaignImportController";
import { GetOwnCampaignImportUseCase } from "#src/modules/import-export/useCase/GetOwnCampaignImportUseCase";
import { UploadOwnCampaignImportPartController } from "#src/modules/import-export/http/controller/UploadOwnCampaignImportPartController";
import { UploadOwnCampaignImportPartUseCase } from "#src/modules/import-export/useCase/UploadOwnCampaignImportPartUseCase";
import { CompleteOwnCampaignImportUploadController } from "#src/modules/import-export/http/controller/CompleteOwnCampaignImportUploadController";
import { CompleteOwnCampaignImportUploadUseCase } from "#src/modules/import-export/useCase/CompleteOwnCampaignImportUploadUseCase";
import { ConfirmOwnCampaignImportController } from "#src/modules/import-export/http/controller/ConfirmOwnCampaignImportController";
import { ConfirmOwnCampaignImportUseCase } from "#src/modules/import-export/useCase/ConfirmOwnCampaignImportUseCase";
import { DeleteOwnCampaignImportController } from "#src/modules/import-export/http/controller/DeleteOwnCampaignImportController";
import { DeleteOwnCampaignImportUseCase } from "#src/modules/import-export/useCase/DeleteOwnCampaignImportUseCase";
import { registerOwnCampaignImportsRoutes } from "#src/modules/import-export/http/routes/v1/OwnCampaignImportsRoutes";
import { registerCampaignImportsRoutes } from "#src/modules/import-export/http/routes/v1/CampaignImportsRoutes";
import { CampaignImportRunner } from "#src/modules/import-export/imports/CampaignImportRunner";
import { CampaignImports, type ImportRecord, RULE_ASSET_TYPES } from "#src/modules/import-export/imports/CampaignImports";
import { campaignImportsPurge } from "#src/modules/import-export/purge/campaignImportsPurge";
import { CampaignImportsService } from "#src/modules/import-export/service/CampaignImportsService";
import { CompleteCampaignImportUploadUseCase } from "#src/modules/import-export/useCase/CompleteCampaignImportUploadUseCase";
import { CompleteImportedContentUseCase } from "#src/modules/import-export/useCase/CompleteImportedContentUseCase";
import { ConfirmCampaignImportUseCase } from "#src/modules/import-export/useCase/ConfirmCampaignImportUseCase";
import { CreateCampaignImportUseCase } from "#src/modules/import-export/useCase/CreateCampaignImportUseCase";
import { DeleteCampaignImportUseCase } from "#src/modules/import-export/useCase/DeleteCampaignImportUseCase";
import { GetCampaignImportTemplateUseCase } from "#src/modules/import-export/useCase/GetCampaignImportTemplateUseCase";
import { GetCampaignImportUseCase } from "#src/modules/import-export/useCase/GetCampaignImportUseCase";
import { ListCampaignImportsUseCase } from "#src/modules/import-export/useCase/ListCampaignImportsUseCase";
import { ListCampaignImportTypesUseCase } from "#src/modules/import-export/useCase/ListCampaignImportTypesUseCase";
import { UploadCampaignImportPartUseCase } from "#src/modules/import-export/useCase/UploadCampaignImportPartUseCase";
import { USERS_MODULE_DEPENDENCIES, type UsersModuleDependencies } from "#src/modules/users/index";
import { campaignExportsPurge } from "#src/modules/import-export/purge/campaignExportsPurge";
import { CampaignExportBuilder } from "#src/modules/import-export/service/CampaignExportBuilder";
import { CampaignExportsService } from "#src/modules/import-export/service/CampaignExportsService";
import { PackageSnapshots } from "#src/modules/import-export/service/PackageSnapshots";
import { DeleteCampaignExportUseCase } from "#src/modules/import-export/useCase/DeleteCampaignExportUseCase";
import { CreateCampaignExportUseCase } from "#src/modules/import-export/useCase/CreateCampaignExportUseCase";
import { GetCampaignExportFileUseCase } from "#src/modules/import-export/useCase/GetCampaignExportFileUseCase";
import { GetCampaignExportLinkUseCase } from "#src/modules/import-export/useCase/GetCampaignExportLinkUseCase";
import { GetCampaignExportUseCase } from "#src/modules/import-export/useCase/GetCampaignExportUseCase";
import { ListCampaignExportsUseCase } from "#src/modules/import-export/useCase/ListCampaignExportsUseCase";
import { PreviewCampaignExportUseCase } from "#src/modules/import-export/useCase/PreviewCampaignExportUseCase";
import { RULESET_MODULE_DEPENDENCIES, type RulesetModuleDependencies } from "#src/modules/ruleset/index";

/**
 * The official package of a ruleset in the shape an import reads: the rule content files of an
 * export, holding the active global content that fits the ruleset (as JSON would bring it).
 */
async function officialPackage(
  db: AppDatabase,
  rulesetId: string,
  imports: CampaignImports,
  builder: CampaignExportBuilder,
): Promise<ImportArchive> {
  const ruleTypes = new Set<string>(RULE_ASSET_TYPES);
  const files = new Set(imports.types().filter((type) => ruleTypes.has(type.assetType)).map((type) => type.file));
  const assetIds = new Set(await imports.parts().content.listOfficialContent(db, rulesetId));
  const data = await builder.officialPackage(db, files, assetIds);

  return {
    files: new Map([...data].map(([name, records]) => [name, JSON.parse(JSON.stringify(records)) as ImportRecord[]])),
    campaign: null,
    systemReferences: [],
    media: () => null,
    mediaPaths: () => [],
    close: async () => {},
  };
}

export const IMPORT_EXPORT_MODULE_DEPENDENCIES = "import-export.module.dependencies";

/**
 * For every module with rows of a campaign: register what it contributes to an export (files,
 * parts of the content's asset, media files, global references) or which tables stay out and why.
 */
export type ImportExportModuleDependencies = {
  exports: CampaignExports;
  /** Kinds of content an import can bring; the content kernel, tags and media provide their parts. */
  imports: CampaignImports;
  /** Marketplace packages: their frozen files in the export format, and adopting them as imports. */
  packages: {
    selection: PackageSnapshots["selection"];
    build: PackageSnapshots["build"];
    startImport: CampaignImportsService["startPackageImport"];
  };
};

/** Cleanup of exports past their week and of builds that never finished. */
const EXPORT_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
/** Cleanup of imports past their time and of checks and writes that never finished. */
const IMPORT_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

async function registerImportExportModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("import-export", importExportPermissionDefinitions);

  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const rulesets = container.dependencies.require<RulesetModuleDependencies>(RULESET_MODULE_DEPENDENCIES);
  const storage = container.ports.storagePort;
  const exports = new CampaignExports();
  const builder = new CampaignExportBuilder(exports, storage);
  const service = new CampaignExportsService(
    container.db,
    container.transactionManager,
    new CampaignExportsRepository(),
    builder,
    storage,
    container.ports.realtime,
    container.ports.eventBus,
    campaigns.service,
    rulesets.service,
    { downloadUrlTtlSeconds: container.config.STORAGE_DOWNLOAD_URL_TTL_SECONDS },
  );

  exports.exclude({
    module: "import-export",
    tables: ["campaign_exports", "campaign_imports"],
    reason: "Export and import jobs themselves, no content",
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

  const users = container.dependencies.require<UsersModuleDependencies>(USERS_MODULE_DEPENDENCIES);
  const imports = new CampaignImports();
  const importsRepository = new CampaignImportsRepository();
  const importsService = new CampaignImportsService(
    container.db,
    container.transactionManager,
    importsRepository,
    storage,
    container.ports.realtime,
    container.ports.eventBus,
    campaigns.service,
    users.service,
    imports,
    new CampaignImportRunner(
      container.db,
      imports,
      importsRepository,
      new CompleteImportedContentUseCase(container.requirePort("history"), imports),
    ),
    campaigns,
    (name) => exports.files().some((file) => file.name === name),
    (db, rulesetId) => officialPackage(db, rulesetId, imports, builder),
  );
  campaigns.registerCreateStep((tx, created) => importsService.startOfficialPackage(tx, created));
  // Campaigns an import is building are read-only until it is done.
  campaigns.registerImporting((campaignIds) => importsService.building(campaignIds));

  // Re-exports keep where content came from first, so importing it again finds it.
  exports.registerAssetPart({
    module: "import-export",
    key: "origin",
    tables: ["asset_origins"],
    async of(context, assetIds) {
      return importsRepository.findOriginsOf(context.db, assetIds);
    },
  });
  container.ports.eventBus.register(new CheckCampaignImportHandler(importsService));
  container.ports.eventBus.register(new ApplyCampaignImportHandler(importsService));
  container.schedules.register({
    name: "import-export.imports.cleanup",
    intervalMs: IMPORT_CLEANUP_INTERVAL_MS,
    run: (now) => importsService.cleanup(now),
  });
  campaigns.purge.register({ module: "import-export.imports", purge: campaignImportsPurge(importsService) });
  const snapshots = new PackageSnapshots(exports, imports, builder, importsRepository);

  container.dependencies.set<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES, {
    exports,
    imports,
    packages: {
      selection: (db, campaignId, actorId, assetIds) => snapshots.selection(db, campaignId, actorId, assetIds),
      build: (input) => snapshots.build(input),
      startImport: (input) => importsService.startPackageImport(input),
    },
  });

  app.register(async (exportApp) => {
    registerCampaignExportsRoutes(exportApp, {
      createCampaignExportController: new CreateCampaignExportController(
        new CreateCampaignExportUseCase(service, campaigns.service),
      ),
      listCampaignExportsController: new ListCampaignExportsController(new ListCampaignExportsUseCase(service)),
      getCampaignExportController: new GetCampaignExportController(new GetCampaignExportUseCase(service)),
      getCampaignExportLinkController: new GetCampaignExportLinkController(new GetCampaignExportLinkUseCase(service)),
      getCampaignExportFileController: new GetCampaignExportFileController(new GetCampaignExportFileUseCase(service)),
      previewCampaignExportController: new PreviewCampaignExportController(
        new PreviewCampaignExportUseCase(service, campaigns.service),
      ),
      deleteCampaignExportController: new DeleteCampaignExportController(new DeleteCampaignExportUseCase(service)),
    });
  });

  app.register(async (importApp) => {
    // Parts go straight to the storage, unread and not limited by the body limit: the service
    // checks their size against what the import announced.
    importApp.addContentTypeParser("application/octet-stream", (_request, payload, done) => {
      done(null, payload);
    });

    registerCampaignImportsRoutes(importApp, {
      listCampaignImportTypesController: new ListCampaignImportTypesController(new ListCampaignImportTypesUseCase(importsService)),
      getCampaignImportTemplateController: new GetCampaignImportTemplateController(
        new GetCampaignImportTemplateUseCase(importsService),
      ),
      createCampaignImportController: new CreateCampaignImportController(
        new CreateCampaignImportUseCase(importsService, campaigns.service),
      ),
      listCampaignImportsController: new ListCampaignImportsController(new ListCampaignImportsUseCase(importsService)),
      getCampaignImportController: new GetCampaignImportController(new GetCampaignImportUseCase(importsService)),
      uploadCampaignImportPartController: new UploadCampaignImportPartController(
        new UploadCampaignImportPartUseCase(importsService),
      ),
      completeCampaignImportUploadController: new CompleteCampaignImportUploadController(
        new CompleteCampaignImportUploadUseCase(importsService, campaigns.service),
      ),
      confirmCampaignImportController: new ConfirmCampaignImportController(
        new ConfirmCampaignImportUseCase(importsService, campaigns.service),
      ),
      deleteCampaignImportController: new DeleteCampaignImportController(new DeleteCampaignImportUseCase(importsService)),
    });
    registerOwnCampaignImportsRoutes(importApp, {
      createOwnCampaignImportController: new CreateOwnCampaignImportController(new CreateOwnCampaignImportUseCase(importsService, campaigns.service)),
      listOwnCampaignImportsController: new ListOwnCampaignImportsController(new ListOwnCampaignImportsUseCase(importsService, campaigns.service)),
      getOwnCampaignImportController: new GetOwnCampaignImportController(new GetOwnCampaignImportUseCase(importsService, campaigns.service)),
      uploadOwnCampaignImportPartController: new UploadOwnCampaignImportPartController(new UploadOwnCampaignImportPartUseCase(importsService, campaigns.service)),
      completeOwnCampaignImportUploadController: new CompleteOwnCampaignImportUploadController(new CompleteOwnCampaignImportUploadUseCase(importsService, campaigns.service)),
      confirmOwnCampaignImportController: new ConfirmOwnCampaignImportController(new ConfirmOwnCampaignImportUseCase(importsService, campaigns.service)),
      deleteOwnCampaignImportController: new DeleteOwnCampaignImportController(new DeleteOwnCampaignImportUseCase(importsService, campaigns.service)),
    });
  });
}

/**
 * Campaigns as files: exports of a whole campaign as ZIP (built by the worker, kept a week), and
 * imports of one kind of content from such a ZIP or a filled-in template (checked and written by
 * the worker). Modules register their part of an export and their kinds of content through
 * `ImportExportModuleDependencies`; assets, tags and media provide their part of every import.
 */
export const importExportModule: AppModule = {
  name: "import-export",
  dependencies: ["system", "auth", "history", "users", "campaigns", "ruleset"],
  register: registerImportExportModule,
};
