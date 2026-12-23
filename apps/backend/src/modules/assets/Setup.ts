import { logEvent } from "#core/log/events/index";
import { LOG_EVENTS } from "#core/log/catalog/index";
import type { FastifyInstance } from "fastify";

import { PublishTranslationChangesHandler } from "#src/modules/assets/events/PublishTranslationChangesHandler";
import { registerAssetExports } from "#src/modules/assets/export/assetExports";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
} from "#src/modules/import-export/index";
import { RULESET_MODULE_DEPENDENCIES, type RulesetModuleDependencies } from "#src/modules/ruleset/index";

import type { AppContainer } from "#core/app/container";
import type { PublicService } from "#core/app/publicService";
import type { AppModule } from "#core/app/moduleSystem";
import { reportError } from "#core/log/reportError";
import {
  CAMPAIGNS_MODULE_DEPENDENCIES,
  type CampaignsModuleDependencies,
} from "#src/modules/campaigns/index";
import { AssetsRepository } from "#src/modules/assets/domain/repository/AssetsRepository";
import { ListMyRecentContentController } from "#src/modules/assets/http/controller/ListMyRecentContentController";
import { ListMyRecentContentUseCase } from "#src/modules/assets/useCase/ListMyRecentContentUseCase";
import { registerAssetsRoutes } from "#src/modules/assets/http/routes/v1/AssetsRoutes";
import { assetsPermissionDefinitions } from "#src/modules/assets/permissions/AssetsPermissions";
import { AssetsService } from "#src/modules/assets/service/AssetsService";
import { ListCampaignAssetsUseCase } from "#src/modules/assets/useCase/ListCampaignAssetsUseCase";
import { GetAssetByIdUseCase } from "#src/modules/assets/useCase/GetAssetByIdUseCase";
import { ListCampaignCatalogUseCase } from "#src/modules/assets/useCase/ListCampaignCatalogUseCase";
import { ListCatalogUseCase } from "#src/modules/assets/useCase/ListCatalogUseCase";
import { LookupCampaignAssetsController } from "#src/modules/assets/http/controller/LookupCampaignAssetsController";
import { LookupCampaignAssetsUseCase } from "#src/modules/assets/useCase/LookupCampaignAssetsUseCase";
import { ListCampaignAssetsController } from "#src/modules/assets/http/controller/ListCampaignAssetsController";
import { GetAssetByIdController } from "#src/modules/assets/http/controller/GetAssetByIdController";
import { ListCampaignCatalogController } from "#src/modules/assets/http/controller/ListCampaignCatalogController";
import { ListCatalogController } from "#src/modules/assets/http/controller/ListCatalogController";
import { GetAssetLicenseController } from "#src/modules/assets/http/controller/GetAssetLicenseController";
import { ListContentLanguagesController } from "#src/modules/assets/http/controller/ListContentLanguagesController";
import { UpdateAssetLanguageController } from "#src/modules/assets/http/controller/UpdateAssetLanguageController";
import { GetAssetTranslationController } from "#src/modules/assets/http/controller/GetAssetTranslationController";
import { ImportAssetTranslationsController } from "#src/modules/assets/http/controller/ImportAssetTranslationsController";
import { ListAssetTranslationsController } from "#src/modules/assets/http/controller/ListAssetTranslationsController";
import { ImportAssetTranslationsUseCase } from "#src/modules/assets/useCase/ImportAssetTranslationsUseCase";
import { ListAssetTranslationsUseCase } from "#src/modules/assets/useCase/ListAssetTranslationsUseCase";
import { MergeAssetTranslationUseCase } from "#src/modules/assets/useCase/MergeAssetTranslationUseCase";
import { UpdateAssetTranslationController } from "#src/modules/assets/http/controller/UpdateAssetTranslationController";
import { UpdateAssetLicenseController } from "#src/modules/assets/http/controller/UpdateAssetLicenseController";
import { GetAssetLicenseUseCase } from "#src/modules/assets/useCase/GetAssetLicenseUseCase";
import { ListContentLanguagesUseCase } from "#src/modules/assets/useCase/ListContentLanguagesUseCase";
import { UpdateAssetLanguageUseCase } from "#src/modules/assets/useCase/UpdateAssetLanguageUseCase";
import { GetAssetTranslationUseCase } from "#src/modules/assets/useCase/GetAssetTranslationUseCase";
import { UpdateAssetTranslationUseCase } from "#src/modules/assets/useCase/UpdateAssetTranslationUseCase";
import { UpdateAssetLicenseUseCase } from "#src/modules/assets/useCase/UpdateAssetLicenseUseCase";
import { assetRemoval } from "#src/modules/assets/erase/removeAssets";
import { purgeCampaignAssets } from "#src/modules/assets/purge/purgeCampaignAssets";

export const ASSETS_MODULE_DEPENDENCIES = "assets.module.dependencies";

const REFERENCE_INDEX_RETRY_MS = 30_000;

/**
 * Public port of the assets module. Domain modules use `service` (createBase, updateMetadata,
 * archiveBase, restoreBase, get, assertAvailable, assertSameCampaign, resolveVariant) inside
 * their own actions and may register visibility providers.
 */
export type AssetsModuleDependencies = {
  service: PublicService<AssetsService>;
  useCases: {
    listCampaignAssets: ListCampaignAssetsUseCase;
    getAssetById: GetAssetByIdUseCase;
    listCampaignCatalog: ListCampaignCatalogUseCase;
    listCatalog: ListCatalogUseCase;
  };
};

async function registerAssetsModule(
  app: FastifyInstance,
  container: AppContainer,
): Promise<void> {
  container.ports.permissionService.registerDefinitions(
    "assets",
    assetsPermissionDefinitions,
  );

  const campaignsDependencies = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);

  const history = container.requirePort("history");
  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);

  const repository = new AssetsRepository();
  const service = new AssetsService(
    container.db,
    container.transactionManager,
    repository,
    campaignsDependencies.access,
    () => container.ports.campaignWrites,
    async (campaignId) => (await container.ports.contentLanguage?.startLanguageOf(campaignId)) ?? null,
  );

  history.register(service.trackedAsset);
  history.register(service.trackedTranslation);
  history.registerVerifier(service.contentVerifier);
  container.ports.eventBus.register(new PublishTranslationChangesHandler(container.ports.realtime));
  // Once all modules registered their content types: bring the reference index up to date, in the
  // background so the app answers meanwhile (deployments do it before the start, in the `reindex`
  // init container). A database that isn't reachable or migrated yet must not stop the app, so a
  // failed attempt is logged and tried again until it succeeds.
  let retry: NodeJS.Timeout | undefined;
  let failures = 0;
  let closed = false;
  const ensureReferenceIndex = async (): Promise<void> => {
    try {
      if (await service.ensureReferenceIndex()) {
        logEvent(LOG_EVENTS.system.contentReindexed, {}, { logger: app.log });
      }
    } catch (err) {
      // A run the shutdown cut off (pool closed) is no failure; the next start finishes it.
      if (closed) return;

      // Reported once; the retries only warn (see the default rulesets).
      if (failures === 0) {
        reportError(app.log, err, "Content reference index could not be built; trying again", {
          task: "content.referenceIndex",
        });
      } else {
        app.log.warn({ err, failures }, "Content reference index could still not be built");
      }

      failures += 1;
      retry = setTimeout(() => void ensureReferenceIndex(), REFERENCE_INDEX_RETRY_MS);
      retry.unref();
    }
  };

  if (container.config.CONTENT_REINDEX_ON_START) {
    app.addHook("onReady", async () => {
      void ensureReferenceIndex();
    });
    app.addHook("onClose", async () => {
      closed = true;
      clearTimeout(retry);
    });
  }

  const listCampaignAssetsUseCase = new ListCampaignAssetsUseCase(service);
  const getAssetByIdUseCase = new GetAssetByIdUseCase(service);
  const listCampaignCatalogUseCase = new ListCampaignCatalogUseCase(service);
  const listCatalogUseCase = new ListCatalogUseCase(service);

  container.dependencies.set<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES, {
    service,
    useCases: {
      listCampaignAssets: listCampaignAssetsUseCase,
      getAssetById: getAssetByIdUseCase,
      listCampaignCatalog: listCampaignCatalogUseCase,
      listCatalog: listCatalogUseCase,
    },
  });

  campaignsDependencies.purge.register({ module: "assets", purge: purgeCampaignAssets });
  container.accountErasure.registerAssetRemoval({ module: "assets", remove: assetRemoval(history) });

  app.register(async (assetsApp) => {
    registerAssetsRoutes(assetsApp, {
      listCampaignAssetsController: new ListCampaignAssetsController(listCampaignAssetsUseCase),
      lookupCampaignAssetsController: new LookupCampaignAssetsController(new LookupCampaignAssetsUseCase(service)),
      getAssetByIdController: new GetAssetByIdController(getAssetByIdUseCase),
      getAssetLicenseController: new GetAssetLicenseController(new GetAssetLicenseUseCase(service)),
      updateAssetLanguageController: new UpdateAssetLanguageController(new UpdateAssetLanguageUseCase(history, service)),
      getAssetTranslationController: new GetAssetTranslationController(new GetAssetTranslationUseCase(service)),
      updateAssetTranslationController: new UpdateAssetTranslationController(new UpdateAssetTranslationUseCase(history, service)),
      listAssetTranslationsController: new ListAssetTranslationsController(
        new ListAssetTranslationsUseCase(service, (db, assetIds) => importExport.origins.originsOf(db, assetIds)),
      ),
      importAssetTranslationsController: new ImportAssetTranslationsController(
        new ImportAssetTranslationsUseCase(service, new MergeAssetTranslationUseCase(history, service), (db, campaignId, originIds) =>
          importExport.origins.copiesOf(db, campaignId, originIds),
        ),
      ),
      listContentLanguagesController: new ListContentLanguagesController(new ListContentLanguagesUseCase(service)),
      updateAssetLicenseController: new UpdateAssetLicenseController(new UpdateAssetLicenseUseCase(history, service)),
      listCampaignCatalogController: new ListCampaignCatalogController(
        listCampaignCatalogUseCase,
      ),
      listCatalogController: new ListCatalogController(listCatalogUseCase),
      listMyRecentContentController: new ListMyRecentContentController(
        new ListMyRecentContentUseCase(service, history, campaignsDependencies.service),
      ),
    });
  });

  const rulesets = container.dependencies.require<RulesetModuleDependencies>(RULESET_MODULE_DEPENDENCIES).service;

  rulesets.registerUsage({ kind: "content", count: (db, rulesetId) => repository.countByRuleset(db, rulesetId) });
  registerAssetExports(importExport, rulesets);
  importExport.imports.provide({
    content: {
      findMany: (assetIds, db) => service.findMany(assetIds, db),
      listByNames: (db, campaignId, assetTypes, names) => service.listByNames(db, campaignId, assetTypes, names),
      findSystemCounterparts: (db, campaignId, named) => service.findSystemCounterparts(db, campaignId, named),
      listOfficialContent: (db, rulesetId, workbenchId) => service.listOfficialContent(db, rulesetId, workbenchId),
      readableAmong: async (context, assetIds, db) => service.readableAmong(context, [...(await service.findMany(assetIds, db)).values()], db),
      updateLicense: async (scope, params) => {
        await service.updateLicense(scope, params);
      },
      updateLanguage: async (scope, params) => {
        await service.updateLanguage(scope, params);
      },
      updateTranslations: (scope, params) => service.translations.replaceAll(scope, params),
      assertCanWrite: async (context, campaignId, db) => {
        await service.assertCanWrite(context, "EDIT", campaignId, db);
      },
    },
  });
}

export const assetsModule: AppModule = {
  name: "assets",
  dependencies: ["system", "auth", "history", "ruleset", "campaigns", "import-export"],
  register: registerAssetsModule,
};
