import { FEATURE_TEXTS } from "#src/modules/features/domain/texts";
import type { FastifyInstance } from "fastify";

import { registerFeatureImport } from "#src/modules/features/imports/featureImport";
import type { AppContainer } from "#core/app/container";
import type { PublicService } from "#core/app/publicService";
import type { AppModule } from "#core/app/moduleSystem";
import { InvalidateFeatureResolutionsHandler } from "#src/modules/features/events/InvalidateFeatureResolutionsHandler";
import { PublishFeatureChangesHandler } from "#src/modules/features/events/PublishFeatureChangesHandler";
import {
  ASSET_LINKS_MODULE_DEPENDENCIES,
  type AssetLinksModuleDependencies,
} from "#src/modules/asset-links/index";
import {
  ASSETS_MODULE_DEPENDENCIES,
  type AssetsModuleDependencies,
} from "#src/modules/assets/index";
import {
  CAMPAIGNS_MODULE_DEPENDENCIES,
  type CampaignsModuleDependencies,
} from "#src/modules/campaigns/index";
import { FeaturesRepository } from "#src/modules/features/domain/repository/FeaturesRepository";
import { FEATURE_ASSET_ACTIONS } from "#src/modules/features/history/TrackedFeature";
import { CreateFeatureController } from "#src/modules/features/http/controller/CreateFeatureController";
import { DeleteFeatureController } from "#src/modules/features/http/controller/DeleteFeatureController";
import { GetFeatureController } from "#src/modules/features/http/controller/GetFeatureController";
import { GetFeatureUsagesController } from "#src/modules/features/http/controller/GetFeatureUsagesController";
import { ListCampaignFeaturesController } from "#src/modules/features/http/controller/ListCampaignFeaturesController";
import { ListFeatureCatalogController } from "#src/modules/features/http/controller/ListFeatureCatalogController";
import { ResolveFeatureController } from "#src/modules/features/http/controller/ResolveFeatureController";
import { RestoreFeatureController } from "#src/modules/features/http/controller/RestoreFeatureController";
import { UpdateFeatureController } from "#src/modules/features/http/controller/UpdateFeatureController";
import { ValidateFeatureController } from "#src/modules/features/http/controller/ValidateFeatureController";
import { registerFeaturesRoutes } from "#src/modules/features/http/routes/v1/FeaturesRoutes";
import { featuresPermissionDefinitions } from "#src/modules/features/permissions/FeaturesPermissions";
import { FeaturesService } from "#src/modules/features/service/FeaturesService";
import { CreateFeatureUseCase } from "#src/modules/features/useCase/CreateFeatureUseCase";
import { DeleteFeatureUseCase } from "#src/modules/features/useCase/DeleteFeatureUseCase";
import { GetFeatureUseCase } from "#src/modules/features/useCase/GetFeatureUseCase";
import { GetFeatureUsagesUseCase } from "#src/modules/features/useCase/GetFeatureUsagesUseCase";
import { FeatureListing } from "#src/modules/features/useCase/FeatureListing";
import { ListCampaignFeaturesUseCase } from "#src/modules/features/useCase/ListCampaignFeaturesUseCase";
import { ListFeatureCatalogUseCase } from "#src/modules/features/useCase/ListFeatureCatalogUseCase";
import { ResolveFeatureUseCase } from "#src/modules/features/useCase/ResolveFeatureUseCase";
import { RestoreFeatureUseCase } from "#src/modules/features/useCase/RestoreFeatureUseCase";
import { UpdateFeatureUseCase } from "#src/modules/features/useCase/UpdateFeatureUseCase";
import { ValidateFeatureUseCase } from "#src/modules/features/useCase/ValidateFeatureUseCase";
import { purgeCampaignFeatures } from "#src/modules/features/purge/purgeCampaignFeatures";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { features } from "#src/modules/features/domain/entities/FeaturesTable";
import { CreateFeatureSchema } from "#src/modules/features/domain/dto/CreateFeatureDto";
import { FeatureLifecycleCommandSchema, UpdateFeatureSchema } from "#src/modules/features/domain/dto/UpdateFeatureDto";

export const FEATURES_MODULE_DEPENDENCIES = "features.module.dependencies";

/**
 * Public port of the features module. Source modules (classes, species, feats, items, monsters)
 * read and resolve features through `service` (`resolveFeature`, `evaluateEffects`) and store
 * grants and bindings themselves.
 */
export type FeaturesModuleDependencies = {
  service: PublicService<FeaturesService>;
};

async function registerFeaturesModule(
  app: FastifyInstance,
  container: AppContainer,
): Promise<void> {
  container.ports.permissionService.registerDefinitions("features", featuresPermissionDefinitions);

  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);

  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);

  const assetLinks = container.dependencies.require<AssetLinksModuleDependencies>(ASSET_LINKS_MODULE_DEPENDENCIES);

  const history = container.requirePort("history");

  const assetsService = assets.service;
  const service = new FeaturesService(
    container.db,
    container.transactionManager,
    new FeaturesRepository(),
    assetsService,
    assetLinks.service,
    campaigns.access,
  );

  history.register(service.trackedFeature);
  container.ports.eventBus.register(new InvalidateFeatureResolutionsHandler(service.cache));
  container.ports.eventBus.register(new PublishFeatureChangesHandler(container.ports.realtime));
  container.memory.register(() => service.cache.clear());
  // Custom features reach players through a release, not through content shares.
  assetsService.registerContentType({
    assetType: "FEATURE",
    kind: "RULE",
    texts: FEATURE_TEXTS,
    editRoutes: (input, db) => service.findEditRoutes(input, db),
    revertibleActions: FEATURE_ASSET_ACTIONS,
    references: (asset, db) => service.listContentReferences(asset, db),
    properties: (asset, db) => service.listContentProperties(asset, db),
    verify: (asset, db) => service.verifyContent(asset, db),
  });

  container.dependencies.set<FeaturesModuleDependencies>(FEATURES_MODULE_DEPENDENCIES, {
    service,
  });

  const listing = new FeatureListing(service, assetsService);
  const create = new CreateFeatureUseCase(history, service.writer);
  const update = new UpdateFeatureUseCase(history, service.writer);
  const archive = new DeleteFeatureUseCase(history, service.writer);
  const restore = new RestoreFeatureUseCase(history, service.writer);

  assetsService.global.register("FEATURE", {
    create: (context, command) => create.execute(context, { campaignId: null, command: CreateFeatureSchema.parse(command) }),
    update: (context, featureId, command) =>
      update.execute(context, { campaignId: null, featureId, command: UpdateFeatureSchema.parse(command) }),
    archive: (context, featureId, command) =>
      archive.execute(context, { campaignId: null, featureId, command: FeatureLifecycleCommandSchema.parse(command) }),
    restore: (context, featureId, command) =>
      restore.execute(context, { campaignId: null, featureId, command: FeatureLifecycleCommandSchema.parse(command) }),
  });

  campaigns.purge.register({ module: "features", purge: purgeCampaignFeatures });

  app.register(async (featuresApp) => {
    registerFeaturesRoutes(featuresApp, {
      listCampaignFeaturesController: new ListCampaignFeaturesController(
        new ListCampaignFeaturesUseCase(listing),
      ),
      listFeatureCatalogController: new ListFeatureCatalogController(
        new ListFeatureCatalogUseCase(listing),
      ),
      getCampaignFeatureController: new GetFeatureController(
        new GetFeatureUseCase(service, assetsService, "campaign"),
      ),
      getCatalogFeatureController: new GetFeatureController(
        new GetFeatureUseCase(service, assetsService, "catalog"),
      ),
      createFeatureController: new CreateFeatureController(create),
      updateFeatureController: new UpdateFeatureController(update),
      deleteFeatureController: new DeleteFeatureController(archive),
      restoreFeatureController: new RestoreFeatureController(restore),
      validateFeatureController: new ValidateFeatureController(
        new ValidateFeatureUseCase(service),
      ),
      getFeatureUsagesController: new GetFeatureUsagesController(
        new GetFeatureUsagesUseCase(service, assetsService),
      ),
      resolveFeatureController: new ResolveFeatureController(
        new ResolveFeatureUseCase(service, assetsService),
      ),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("features", "features", features, { content: true }));
  registerFeatureImport(importExport, service, { create, update });
}

export const featuresModule: AppModule = {
  name: "features",
  dependencies: [
    "system",
    "auth",
    "history",
    "campaigns",
    "import-export",
    "assets",
    "asset-links",
  ],
  register: registerFeaturesModule,
};
