import type { FastifyInstance } from "fastify";

import { registerLinkPart } from "#src/modules/asset-links/imports/linkPart";
import type { AppContainer } from "#core/app/container";
import type { PublicService } from "#core/app/publicService";
import type { AppModule } from "#core/app/moduleSystem";
import { AssetLinksRepository } from "#src/modules/asset-links/domain/repository/AssetLinksRepository";
import { CreateAssetLinkController } from "#src/modules/asset-links/http/controller/CreateAssetLinkController";
import { DeleteAssetLinkController } from "#src/modules/asset-links/http/controller/DeleteAssetLinkController";
import { GetAssetUsagesController } from "#src/modules/asset-links/http/controller/GetAssetUsagesController";
import { ListAssetLinksController } from "#src/modules/asset-links/http/controller/ListAssetLinksController";
import { UpdateAssetLinkController } from "#src/modules/asset-links/http/controller/UpdateAssetLinkController";
import { registerAssetLinksRoutes } from "#src/modules/asset-links/http/routes/v1/AssetLinksRoutes";
import { assetLinksPermissionDefinitions } from "#src/modules/asset-links/permissions/AssetLinksPermissions";
import { AssetLinksService } from "#src/modules/asset-links/service/AssetLinksService";
import {
  AssetRelationRegistry,
  RELATED_TO_RELATION,
} from "#src/modules/asset-links/service/AssetRelationRegistry";
import { CreateAssetLinkUseCase } from "#src/modules/asset-links/useCase/CreateAssetLinkUseCase";
import { DeleteAssetLinkUseCase } from "#src/modules/asset-links/useCase/DeleteAssetLinkUseCase";
import { GetAssetUsagesUseCase } from "#src/modules/asset-links/useCase/GetAssetUsagesUseCase";
import { ListAssetLinksUseCase } from "#src/modules/asset-links/useCase/ListAssetLinksUseCase";
import { UpdateAssetLinkUseCase } from "#src/modules/asset-links/useCase/UpdateAssetLinkUseCase";
import {
  ASSETS_MODULE_DEPENDENCIES,
  type AssetsModuleDependencies,
} from "#src/modules/assets/index";
import {
  CAMPAIGNS_MODULE_DEPENDENCIES,
  type CampaignsModuleDependencies,
} from "#src/modules/campaigns/index";
import { assetLinkRemoval } from "#src/modules/asset-links/erase/removeAssetLinks";
import { purgeCampaignAssetLinks } from "#src/modules/asset-links/purge/purgeCampaignAssetLinks";
import { registerLinkExports } from "#src/modules/asset-links/export/linkExports";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
} from "#src/modules/import-export/index";

export const ASSET_LINKS_MODULE_DEPENDENCIES = "asset-links.module.dependencies";

/**
 * Public port of the asset-links module. Domain modules register their relations
 * (`service.relations.register`), usage providers and edit routes, and use `createLink`,
 * `updateLink` and `removeLink` inside their own actions.
 */
export type AssetLinksModuleDependencies = {
  service: PublicService<AssetLinksService>;
};

async function registerAssetLinksModule(
  app: FastifyInstance,
  container: AppContainer,
): Promise<void> {
  container.ports.permissionService.registerDefinitions(
    "asset-links",
    assetLinksPermissionDefinitions,
  );

  const assetsDependencies = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);

  const campaignsDependencies = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);

  const history = container.requirePort("history");

  const assetsService = assetsDependencies.service;
  const relations = new AssetRelationRegistry();

  relations.register(RELATED_TO_RELATION);

  const service = new AssetLinksService(
    container.db,
    container.transactionManager,
    new AssetLinksRepository(),
    relations,
    assetsService,
    campaignsDependencies.access,
    app.log,
  );

  history.register(service.trackedLink);

  assetsService.registerArchiveGuard({
    name: "asset-links",
    assertCanArchive: (asset, db, context) => service.assertNoBlockingUsages(asset, db, context),
  });

  assetsService.registerDeleteGuard({
    name: "asset-links",
    assertCanDelete: (asset, db, context) => service.assertUnused(asset, db, context),
  });

  container.dependencies.set<AssetLinksModuleDependencies>(ASSET_LINKS_MODULE_DEPENDENCIES, {
    service,
  });

  const listAssetLinksUseCase = new ListAssetLinksUseCase(service, assetsService);
  const createAssetLinkUseCase = new CreateAssetLinkUseCase(history, service, assetsService);
  const updateAssetLinkUseCase = new UpdateAssetLinkUseCase(history, service, assetsService);
  const deleteAssetLinkUseCase = new DeleteAssetLinkUseCase(history, service, assetsService);
  const getAssetUsagesUseCase = new GetAssetUsagesUseCase(service, assetsService);

  campaignsDependencies.purge.register({ module: "asset-links", purge: purgeCampaignAssetLinks });
  container.accountErasure.registerAssetRemoval({ module: "asset-links", remove: assetLinkRemoval(history) });

  app.register(async (assetLinksApp) => {
    registerAssetLinksRoutes(assetLinksApp, {
      listAssetLinksController: new ListAssetLinksController(listAssetLinksUseCase),
      createAssetLinkController: new CreateAssetLinkController(createAssetLinkUseCase),
      updateAssetLinkController: new UpdateAssetLinkController(updateAssetLinkUseCase),
      deleteAssetLinkController: new DeleteAssetLinkController(deleteAssetLinkUseCase),
      getAssetUsagesController: new GetAssetUsagesController(getAssetUsagesUseCase),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  registerLinkExports(importExport);
  registerLinkPart(importExport, createAssetLinkUseCase, service.relations);
}

export const assetLinksModule: AppModule = {
  name: "asset-links",
  dependencies: ["system", "auth", "history", "campaigns", "import-export", "assets"],
  register: registerAssetLinksModule,
};
