import { BACKGROUND_TEXTS } from "#src/modules/backgrounds/domain/texts";
import type { FastifyInstance } from "fastify";
import { registerBackgroundImport } from "#src/modules/backgrounds/imports/backgroundImport";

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
  BACKGROUND_SECTIONS,
  type BackgroundSection,
} from "#src/modules/backgrounds/domain/dto/ResponseBackgroundDto";
import { BackgroundsRepository } from "#src/modules/backgrounds/domain/repository/BackgroundsRepository";
import { BACKGROUND_ASSET_ACTIONS } from "#src/modules/backgrounds/history/TrackedBackground";
import { CreateBackgroundController } from "#src/modules/backgrounds/http/controller/CreateBackgroundController";
import { DeleteBackgroundController } from "#src/modules/backgrounds/http/controller/DeleteBackgroundController";
import { GetBackgroundController } from "#src/modules/backgrounds/http/controller/GetBackgroundController";
import { GetBackgroundFeatOptionsController } from "#src/modules/backgrounds/http/controller/GetBackgroundFeatOptionsController";
import { GetBackgroundSectionController } from "#src/modules/backgrounds/http/controller/GetBackgroundSectionController";
import { GetBackgroundUsagesController } from "#src/modules/backgrounds/http/controller/GetBackgroundUsagesController";
import { ListBackgroundCatalogController } from "#src/modules/backgrounds/http/controller/ListBackgroundCatalogController";
import { ListCampaignBackgroundsController } from "#src/modules/backgrounds/http/controller/ListCampaignBackgroundsController";
import { ResolveBackgroundController } from "#src/modules/backgrounds/http/controller/ResolveBackgroundController";
import { RestoreBackgroundController } from "#src/modules/backgrounds/http/controller/RestoreBackgroundController";
import { UpdateBackgroundController } from "#src/modules/backgrounds/http/controller/UpdateBackgroundController";
import { ValidateBackgroundController } from "#src/modules/backgrounds/http/controller/ValidateBackgroundController";
import { registerBackgroundsRoutes } from "#src/modules/backgrounds/http/routes/v1/BackgroundsRoutes";
import { backgroundsPermissionDefinitions } from "#src/modules/backgrounds/permissions/BackgroundsPermissions";
import { BackgroundSelectionService } from "#src/modules/backgrounds/service/BackgroundSelectionService";
import { BackgroundsService } from "#src/modules/backgrounds/service/BackgroundsService";
import { BackgroundReader } from "#src/modules/backgrounds/useCase/BackgroundReader";
import { CreateBackgroundUseCase } from "#src/modules/backgrounds/useCase/CreateBackgroundUseCase";
import { DeleteBackgroundUseCase } from "#src/modules/backgrounds/useCase/DeleteBackgroundUseCase";
import { GetBackgroundFeatOptionsUseCase } from "#src/modules/backgrounds/useCase/GetBackgroundFeatOptionsUseCase";
import { GetBackgroundSectionUseCase } from "#src/modules/backgrounds/useCase/GetBackgroundSectionUseCase";
import { GetBackgroundUsagesUseCase } from "#src/modules/backgrounds/useCase/GetBackgroundUsagesUseCase";
import { GetBackgroundUseCase } from "#src/modules/backgrounds/useCase/GetBackgroundUseCase";
import { BackgroundListing } from "#src/modules/backgrounds/useCase/BackgroundListing";
import { ListBackgroundCatalogUseCase } from "#src/modules/backgrounds/useCase/ListBackgroundCatalogUseCase";
import { ListCampaignBackgroundsUseCase } from "#src/modules/backgrounds/useCase/ListCampaignBackgroundsUseCase";
import { ResolveBackgroundUseCase } from "#src/modules/backgrounds/useCase/ResolveBackgroundUseCase";
import { RestoreBackgroundUseCase } from "#src/modules/backgrounds/useCase/RestoreBackgroundUseCase";
import { UpdateBackgroundUseCase } from "#src/modules/backgrounds/useCase/UpdateBackgroundUseCase";
import { ValidateBackgroundUseCase } from "#src/modules/backgrounds/useCase/ValidateBackgroundUseCase";
import {
  CAMPAIGNS_MODULE_DEPENDENCIES,
  type CampaignsModuleDependencies,
} from "#src/modules/campaigns/index";
import { FEATS_MODULE_DEPENDENCIES, type FeatsModuleDependencies } from "#src/modules/feats/index";
import {
  FEATURES_MODULE_DEPENDENCIES,
  type FeaturesModuleDependencies,
} from "#src/modules/features/index";
import { ITEMS_MODULE_DEPENDENCIES, type ItemsModuleDependencies } from "#src/modules/items/index";
import {
  RULESET_MODULE_DEPENDENCIES,
  type RulesetModuleDependencies,
} from "#src/modules/ruleset/index";
import { MEDIA_MODULE_DEPENDENCIES, type MediaModuleDependencies } from "#src/modules/media/index";
import { PublishBackgroundChangesHandler } from "#src/modules/backgrounds/events/PublishBackgroundChangesHandler";
import { ForkBackgroundController } from "#src/modules/backgrounds/http/controller/ForkBackgroundController";
import { ForkBackgroundUseCase } from "#src/modules/backgrounds/useCase/ForkBackgroundUseCase";
import { purgeCampaignBackgrounds } from "#src/modules/backgrounds/purge/purgeCampaignBackgrounds";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { backgrounds } from "#src/modules/backgrounds/domain/entities/BackgroundsTable";
import { CreateBackgroundSchema } from "#src/modules/backgrounds/domain/dto/CreateBackgroundDto";
import {
  BackgroundLifecycleCommandSchema,
  UpdateBackgroundSchema,
} from "#src/modules/backgrounds/domain/dto/UpdateBackgroundDto";

export const BACKGROUNDS_MODULE_DEPENDENCIES = "backgrounds.module.dependencies";

/**
 * Public port of the backgrounds module. The character modules check a background through
 * `service` (`requireSelectableBackground`) and the choices of a character through `selection`
 * (`resolveBackground`, with the full definition), and store the assignment, the item instances,
 * coins and proficiencies it yields themselves, in their own transaction (passing its handle as
 * `db`), each value with the background as its source.
 */
export type BackgroundsModuleDependencies = {
  service: PublicService<BackgroundsService>;
  selection: PublicService<BackgroundSelectionService>;
};

async function registerBackgroundsModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("backgrounds", backgroundsPermissionDefinitions);

  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const assetLinks = container.dependencies.require<AssetLinksModuleDependencies>(ASSET_LINKS_MODULE_DEPENDENCIES);
  const features = container.dependencies.require<FeaturesModuleDependencies>(FEATURES_MODULE_DEPENDENCIES);
  const feats = container.dependencies.require<FeatsModuleDependencies>(FEATS_MODULE_DEPENDENCIES);
  const items = container.dependencies.require<ItemsModuleDependencies>(ITEMS_MODULE_DEPENDENCIES);
  const rulesets = container.dependencies.require<RulesetModuleDependencies>(RULESET_MODULE_DEPENDENCIES);
  const media = container.dependencies.require<MediaModuleDependencies>(MEDIA_MODULE_DEPENDENCIES);
  const history = container.requirePort("history");

  const assetsService = assets.service;
  const service = new BackgroundsService(
    container.db,
    container.transactionManager,
    new BackgroundsRepository(),
    assetsService,
    assetLinks.service,
    features.service,
    feats.service,
    items.service,
    campaigns.access,
    rulesets.service,
  );
  const selection = new BackgroundSelectionService(service);

  history.register(service.trackedBackground);
  container.ports.eventBus.register(new PublishBackgroundChangesHandler(container.ports.realtime));
  // Custom features, feats and items of a released background become visible with it.
  assetsService.registerVisibilityProvider({
    name: "background-content",
    visibleIds: (input) => service.releasedContentIds(input),
  });
  // Custom backgrounds reach players through a release, not through content shares.
  assetsService.registerContentType({
    assetType: "BACKGROUND",
    kind: "RULE",
    texts: BACKGROUND_TEXTS,
    editRoutes: (input, db) => service.findEditRoutes(input, db),
    revertibleActions: BACKGROUND_ASSET_ACTIONS,
    references: (asset, db) => service.listContentReferences(asset, db),
    verify: (asset, db) => service.verifyContent(asset, db),
  });

  container.dependencies.set<BackgroundsModuleDependencies>(BACKGROUNDS_MODULE_DEPENDENCIES, {
    service,
    selection,
  });

  const listing = new BackgroundListing(service, assetsService);
  const reader = new BackgroundReader(service, assetsService);
  const catalogSectionControllers = Object.fromEntries(
    BACKGROUND_SECTIONS.map((section) => [
      section,
      new GetBackgroundSectionController(new GetBackgroundSectionUseCase(reader, section)),
    ]),
  ) as Record<BackgroundSection, GetBackgroundSectionController>;

  campaigns.purge.register({ module: "backgrounds", purge: purgeCampaignBackgrounds });

  const create = new CreateBackgroundUseCase(history, service.writer);
  const update = new UpdateBackgroundUseCase(history, service.writer);
  const archive = new DeleteBackgroundUseCase(history, service.writer);
  const restore = new RestoreBackgroundUseCase(history, service.writer);

  assetsService.global.register("BACKGROUND", {
    create: (context, command) =>
      create.execute(context, { campaignId: null, command: CreateBackgroundSchema.parse(command) }),
    update: (context, backgroundId, command) =>
      update.execute(context, { campaignId: null, backgroundId, command: UpdateBackgroundSchema.parse(command) }),
    archive: (context, backgroundId, command) =>
      archive.execute(context, { campaignId: null, backgroundId, command: BackgroundLifecycleCommandSchema.parse(command) }),
    restore: (context, backgroundId, command) =>
      restore.execute(context, { campaignId: null, backgroundId, command: BackgroundLifecycleCommandSchema.parse(command) }),
  });

  app.register(async (backgroundsApp) => {
    registerBackgroundsRoutes(backgroundsApp, {
      listCampaignBackgroundsController: new ListCampaignBackgroundsController(
        new ListCampaignBackgroundsUseCase(listing),
      ),
      listBackgroundCatalogController: new ListBackgroundCatalogController(
        new ListBackgroundCatalogUseCase(listing),
      ),
      getCampaignBackgroundController: new GetBackgroundController(
        new GetBackgroundUseCase(service, reader, "campaign"),
      ),
      getCatalogBackgroundController: new GetBackgroundController(
        new GetBackgroundUseCase(service, reader, "catalog"),
      ),
      catalogSectionControllers,
      getCampaignBackgroundUsagesController: new GetBackgroundUsagesController(
        new GetBackgroundUsagesUseCase(service, assetsService, true),
      ),
      getCatalogBackgroundUsagesController: new GetBackgroundUsagesController(
        new GetBackgroundUsagesUseCase(service, assetsService, false),
      ),
      resolveBackgroundController: new ResolveBackgroundController(
        new ResolveBackgroundUseCase(reader, selection),
      ),
      getBackgroundFeatOptionsController: new GetBackgroundFeatOptionsController(
        new GetBackgroundFeatOptionsUseCase(reader, selection),
      ),
      createBackgroundController: new CreateBackgroundController(create),
      updateBackgroundController: new UpdateBackgroundController(update),
      deleteBackgroundController: new DeleteBackgroundController(archive),
      restoreBackgroundController: new RestoreBackgroundController(restore),
      validateBackgroundController: new ValidateBackgroundController(new ValidateBackgroundUseCase(service)),
      forkBackgroundController: new ForkBackgroundController(
        new ForkBackgroundUseCase(history, service.writer, service, assetsService, media.service),
      ),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("backgrounds", "backgrounds", backgrounds, { content: true }));
  registerBackgroundImport(importExport, service, { create, update });
}

export const backgroundsModule: AppModule = {
  name: "backgrounds",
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
    "feats",
    "items",
    "media",
  ],
  register: registerBackgroundsModule,
};
