import { NPC_TEXTS } from "#src/modules/npcs/domain/texts";
import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import { ACTORS_MODULE_DEPENDENCIES, type ActorsModuleDependencies } from "#src/modules/actors/index";
import {
  ASSET_LINKS_MODULE_DEPENDENCIES,
  type AssetLinksModuleDependencies,
} from "#src/modules/asset-links/index";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { NpcPlayerViewSchema } from "#src/modules/npcs/domain/dto/ResponseNpcDto";
import { NpcsRepository } from "#src/modules/npcs/domain/repository/NpcsRepository";
import { PublishNpcChangesHandler } from "#src/modules/npcs/events/PublishNpcChangesHandler";
import { NPC_ASSET_ACTIONS } from "#src/modules/npcs/history/TrackedNpc";
import { CreateNpcController } from "#src/modules/npcs/http/controller/CreateNpcController";
import { DeleteNpcController } from "#src/modules/npcs/http/controller/DeleteNpcController";
import { GetNpcController } from "#src/modules/npcs/http/controller/GetNpcController";
import { GetNpcUsagesController } from "#src/modules/npcs/http/controller/GetNpcUsagesController";
import { ListNpcsController } from "#src/modules/npcs/http/controller/ListNpcsController";
import { RestoreNpcController } from "#src/modules/npcs/http/controller/RestoreNpcController";
import { UpdateNpcController } from "#src/modules/npcs/http/controller/UpdateNpcController";
import { registerNpcsRoutes } from "#src/modules/npcs/http/routes/v1/NpcsRoutes";
import { npcsPermissionDefinitions } from "#src/modules/npcs/permissions/NpcsPermissions";
import { purgeCampaignNpcs } from "#src/modules/npcs/purge/purgeCampaignNpcs";
import { NpcsService } from "#src/modules/npcs/service/NpcsService";
import { NPC_RELATIONSHIP } from "#src/modules/npcs/service/npcRelationship";
import { registerNpcImport } from "#src/modules/npcs/imports/npcImport";
import { CreateNpcUseCase } from "#src/modules/npcs/useCase/CreateNpcUseCase";
import { DeleteNpcUseCase } from "#src/modules/npcs/useCase/DeleteNpcUseCase";
import { GetNpcUsagesUseCase } from "#src/modules/npcs/useCase/GetNpcUsagesUseCase";
import { GetNpcUseCase } from "#src/modules/npcs/useCase/GetNpcUseCase";
import { ListNpcsUseCase } from "#src/modules/npcs/useCase/ListNpcsUseCase";
import { RestoreNpcUseCase } from "#src/modules/npcs/useCase/RestoreNpcUseCase";
import { UpdateNpcUseCase } from "#src/modules/npcs/useCase/UpdateNpcUseCase";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { npcs } from "#src/modules/npcs/domain/entities/NpcsTable";

async function registerNpcsModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("npcs", npcsPermissionDefinitions);

  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const assetLinks = container.dependencies.require<AssetLinksModuleDependencies>(ASSET_LINKS_MODULE_DEPENDENCIES);
  const actors = container.dependencies.require<ActorsModuleDependencies>(ACTORS_MODULE_DEPENDENCIES);
  const history = container.requirePort("history");
  const assetsService = assets.service;
  const service = new NpcsService(
    container.db,
    container.transactionManager,
    new NpcsRepository(),
    assetsService,
    assetLinks.service,
    campaigns.access,
    actors.service,
  );

  history.register(service.trackedNpc);
  assetLinks.service.relations.register(NPC_RELATIONSHIP);
  // Players learn of a person through a content share, which shows its player view.
  assetsService.registerContentType({
    assetType: "NPC",
    kind: "STORY",
    texts: NPC_TEXTS,
    playerView: {
      schema: NpcPlayerViewSchema,
      load: (input, db) => service.loadPlayerView(input, db),
    },
    editRoutes: (input, db) => service.findEditRoutes(input, db),
    revertibleActions: NPC_ASSET_ACTIONS,
    references: (asset, db) => service.listContentReferences(asset, db),
    verify: (asset, db) => service.verifyContent(asset, db),
    // A person of a species keeps an archived species in the catalog.
    usesContent: true,
  });
  container.ports.eventBus.register(new PublishNpcChangesHandler(container.ports.realtime));
  campaigns.purge.register({ module: "npcs", purge: purgeCampaignNpcs });

  const createNpcUseCase = new CreateNpcUseCase(history, service.writer, service);
  const updateNpcUseCase = new UpdateNpcUseCase(history, service.writer, service);

  app.register(async (npcsApp) => {
    registerNpcsRoutes(npcsApp, {
      listNpcsController: new ListNpcsController(new ListNpcsUseCase(service, assetsService)),
      createNpcController: new CreateNpcController(createNpcUseCase),
      getNpcController: new GetNpcController(new GetNpcUseCase(service, assetsService)),
      updateNpcController: new UpdateNpcController(updateNpcUseCase),
      deleteNpcController: new DeleteNpcController(new DeleteNpcUseCase(history, service.writer, service)),
      restoreNpcController: new RestoreNpcController(new RestoreNpcUseCase(history, service.writer, service)),
      getNpcUsagesController: new GetNpcUsagesController(
        new GetNpcUsagesUseCase(service, assetsService, assetLinks.service),
      ),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("npcs", "npcs", npcs, { content: true }));
  registerNpcImport(importExport, service, actors.service, { create: createNpcUseCase, update: updateNpcUseCase });
}

export const npcsModule: AppModule = {
  name: "npcs",
  dependencies: ["system", "auth", "history", "campaigns", "import-export", "assets", "asset-links", "actors"],
  register: registerNpcsModule,
};
