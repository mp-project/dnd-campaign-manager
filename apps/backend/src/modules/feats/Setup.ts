import { FEAT_TEXTS } from "#src/modules/feats/domain/texts";
import type { FastifyInstance } from "fastify";
import { registerFeatImport } from "#src/modules/feats/imports/featImport";

import type { AppContainer } from "#core/app/container";
import type { PublicService } from "#core/app/publicService";
import type { AppModule } from "#core/app/moduleSystem";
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
import { MEDIA_MODULE_DEPENDENCIES, type MediaModuleDependencies } from "#src/modules/media/index";
import {
  FEATURES_MODULE_DEPENDENCIES,
  type FeaturesModuleDependencies,
} from "#src/modules/features/index";
import { PublishFeatChangesHandler } from "#src/modules/feats/events/PublishFeatChangesHandler";
import { FeatsRepository } from "#src/modules/feats/domain/repository/FeatsRepository";
import { FEAT_ASSET_ACTIONS } from "#src/modules/feats/history/TrackedFeat";
import { CheckFeatEligibilityController } from "#src/modules/feats/http/controller/CheckFeatEligibilityController";
import { CreateFeatController } from "#src/modules/feats/http/controller/CreateFeatController";
import { DeleteFeatController } from "#src/modules/feats/http/controller/DeleteFeatController";
import { ForkFeatController } from "#src/modules/feats/http/controller/ForkFeatController";
import { GetFeatCategoriesController } from "#src/modules/feats/http/controller/GetFeatCategoriesController";
import { GetFeatController } from "#src/modules/feats/http/controller/GetFeatController";
import { GetFeatSectionController } from "#src/modules/feats/http/controller/GetFeatSectionController";
import { ListCampaignFeatsController } from "#src/modules/feats/http/controller/ListCampaignFeatsController";
import { ListFeatCatalogController } from "#src/modules/feats/http/controller/ListFeatCatalogController";
import { ResolveFeatController } from "#src/modules/feats/http/controller/ResolveFeatController";
import { RestoreFeatController } from "#src/modules/feats/http/controller/RestoreFeatController";
import { UpdateFeatController } from "#src/modules/feats/http/controller/UpdateFeatController";
import { ValidateFeatController } from "#src/modules/feats/http/controller/ValidateFeatController";
import { registerFeatsRoutes } from "#src/modules/feats/http/routes/v1/FeatsRoutes";
import { featsPermissionDefinitions } from "#src/modules/feats/permissions/FeatsPermissions";
import { FeatSelectionService } from "#src/modules/feats/service/FeatSelectionService";
import { FeatsService } from "#src/modules/feats/service/FeatsService";
import { FeatReader } from "#src/modules/feats/useCase/FeatReader";
import { CheckFeatEligibilityUseCase } from "#src/modules/feats/useCase/CheckFeatEligibilityUseCase";
import { CreateFeatUseCase } from "#src/modules/feats/useCase/CreateFeatUseCase";
import { DeleteFeatUseCase } from "#src/modules/feats/useCase/DeleteFeatUseCase";
import { FeatListing } from "#src/modules/feats/useCase/FeatListing";
import { ForkFeatUseCase } from "#src/modules/feats/useCase/ForkFeatUseCase";
import { GetFeatCategoriesUseCase } from "#src/modules/feats/useCase/GetFeatCategoriesUseCase";
import { GetFeatChoicesUseCase } from "#src/modules/feats/useCase/GetFeatChoicesUseCase";
import { GetFeatFeaturesUseCase } from "#src/modules/feats/useCase/GetFeatFeaturesUseCase";
import { GetFeatPrerequisitesUseCase } from "#src/modules/feats/useCase/GetFeatPrerequisitesUseCase";
import { GetFeatUsagesUseCase } from "#src/modules/feats/useCase/GetFeatUsagesUseCase";
import { GetFeatUseCase } from "#src/modules/feats/useCase/GetFeatUseCase";
import { ListCampaignFeatsUseCase } from "#src/modules/feats/useCase/ListCampaignFeatsUseCase";
import { ListFeatCatalogUseCase } from "#src/modules/feats/useCase/ListFeatCatalogUseCase";
import { ResolveFeatUseCase } from "#src/modules/feats/useCase/ResolveFeatUseCase";
import { RestoreFeatUseCase } from "#src/modules/feats/useCase/RestoreFeatUseCase";
import { UpdateFeatUseCase } from "#src/modules/feats/useCase/UpdateFeatUseCase";
import { ValidateFeatUseCase } from "#src/modules/feats/useCase/ValidateFeatUseCase";
import {
  RULESET_MODULE_DEPENDENCIES,
  type RulesetModuleDependencies,
} from "#src/modules/ruleset/index";
import { purgeCampaignFeats } from "#src/modules/feats/purge/purgeCampaignFeats";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { feats } from "#src/modules/feats/domain/entities/FeatsTable";
import { CreateFeatSchema } from "#src/modules/feats/domain/dto/CreateFeatDto";
import { FeatLifecycleCommandSchema, UpdateFeatSchema } from "#src/modules/feats/domain/dto/UpdateFeatDto";

export const FEATS_MODULE_DEPENDENCIES = "feats.module.dependencies";

/**
 * Public port of the feats module. The character modules read feats through `service`
 * (`requireSelectableFeat`, `requireReadableFeat`) and check and resolve a character's feat
 * through `selection` (`checkEligibility`, `resolveFeat`), with the full view (`isVisible` always
 * true). They store which feats a character took, with its choices, themselves, in their own
 * transaction, and pass its handle as `db`.
 */
export type FeatsModuleDependencies = {
  service: PublicService<FeatsService>;
  selection: PublicService<FeatSelectionService>;
};

async function registerFeatsModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("feats", featsPermissionDefinitions);

  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const assetLinks = container.dependencies.require<AssetLinksModuleDependencies>(ASSET_LINKS_MODULE_DEPENDENCIES);
  const features = container.dependencies.require<FeaturesModuleDependencies>(FEATURES_MODULE_DEPENDENCIES);
  const rulesets = container.dependencies.require<RulesetModuleDependencies>(RULESET_MODULE_DEPENDENCIES);
  const media = container.dependencies.require<MediaModuleDependencies>(MEDIA_MODULE_DEPENDENCIES);
  const history = container.requirePort("history");

  const assetsService = assets.service;
  const service = new FeatsService(
    container.db,
    container.transactionManager,
    new FeatsRepository(),
    assetsService,
    assetLinks.service,
    features.service,
    campaigns.access,
    rulesets.service,
  );
  const selection = new FeatSelectionService(container.db, assetsService, features.service);

  history.register(service.trackedFeat);
  container.ports.eventBus.register(new PublishFeatChangesHandler(container.ports.realtime));
  // Custom features of a released feat become visible with it.
  assetsService.registerVisibilityProvider({
    name: "feat-features",
    visibleIds: (input) => service.releasedContentIds(input),
  });
  // Custom feats reach players through a release, not through content shares.
  assetsService.registerContentType({
    assetType: "FEAT",
    kind: "RULE",
    texts: FEAT_TEXTS,
    editRoutes: (input, db) => service.findEditRoutes(input, db),
    revertibleActions: FEAT_ASSET_ACTIONS,
    references: (asset, db) => service.listContentReferences(asset, db),
    verify: (asset, db) => service.verifyContent(asset, db),
    properties: (asset, db) => service.listContentProperties(asset, db),
  });

  container.dependencies.set<FeatsModuleDependencies>(FEATS_MODULE_DEPENDENCIES, {
    service,
    selection,
  });

  const listing = new FeatListing(service, assetsService);
  const reader = new FeatReader(service, assetsService);

  campaigns.purge.register({ module: "feats", purge: purgeCampaignFeats });

  const create = new CreateFeatUseCase(history, service.writer);
  const update = new UpdateFeatUseCase(history, service.writer);
  const archive = new DeleteFeatUseCase(history, service.writer);
  const restore = new RestoreFeatUseCase(history, service.writer);

  assetsService.global.register("FEAT", {
    create: (context, command) => create.execute(context, { campaignId: null, command: CreateFeatSchema.parse(command) }),
    update: (context, featId, command) =>
      update.execute(context, { campaignId: null, featId, command: UpdateFeatSchema.parse(command) }),
    archive: (context, featId, command) =>
      archive.execute(context, { campaignId: null, featId, command: FeatLifecycleCommandSchema.parse(command) }),
    restore: (context, featId, command) =>
      restore.execute(context, { campaignId: null, featId, command: FeatLifecycleCommandSchema.parse(command) }),
  });

  app.register(async (featsApp) => {
    registerFeatsRoutes(featsApp, {
      listCampaignFeatsController: new ListCampaignFeatsController(new ListCampaignFeatsUseCase(listing)),
      listFeatCatalogController: new ListFeatCatalogController(new ListFeatCatalogUseCase(listing)),
      getCampaignFeatController: new GetFeatController(new GetFeatUseCase(service, reader, "campaign")),
      getCatalogFeatController: new GetFeatController(new GetFeatUseCase(service, reader, "catalog")),
      getFeatCategoriesController: new GetFeatCategoriesController(
        new GetFeatCategoriesUseCase(service, assetsService),
      ),
      getFeatPrerequisitesController: new GetFeatSectionController(new GetFeatPrerequisitesUseCase(reader)),
      getFeatChoicesController: new GetFeatSectionController(new GetFeatChoicesUseCase(reader)),
      getFeatFeaturesController: new GetFeatSectionController(new GetFeatFeaturesUseCase(reader)),
      getCampaignFeatUsagesController: new GetFeatSectionController(
        new GetFeatUsagesUseCase(reader, service, true),
      ),
      getCatalogFeatUsagesController: new GetFeatSectionController(
        new GetFeatUsagesUseCase(reader, service, false),
      ),
      checkFeatEligibilityController: new CheckFeatEligibilityController(
        new CheckFeatEligibilityUseCase(reader, selection),
      ),
      resolveFeatController: new ResolveFeatController(new ResolveFeatUseCase(reader, selection)),
      forkFeatController: new ForkFeatController(new ForkFeatUseCase(history, service.writer, service, assetsService, media.service)),
      createFeatController: new CreateFeatController(create),
      updateFeatController: new UpdateFeatController(update),
      deleteFeatController: new DeleteFeatController(archive),
      restoreFeatController: new RestoreFeatController(restore),
      validateFeatController: new ValidateFeatController(new ValidateFeatUseCase(service)),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("feats", "feats", feats, { content: true }));
  registerFeatImport(importExport, service, { create, update });
}

export const featsModule: AppModule = {
  name: "feats",
  dependencies: [
    "system",
    "auth",
    "history",
    "ruleset",
    "campaigns",
    "import-export",
    "assets",
    "asset-links",
    "features",
    "media",
  ],
  register: registerFeatsModule,
};
