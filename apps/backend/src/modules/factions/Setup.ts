import { FACTION_TEXTS } from "#src/modules/factions/domain/texts";
import type { PublicService } from "#core/app/publicService";
import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import {
  ASSET_LINKS_MODULE_DEPENDENCIES,
  type AssetLinksModuleDependencies,
} from "#src/modules/asset-links/index";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { FactionPlayerViewSchema } from "#src/modules/factions/domain/dto/ResponseFactionDto";
import { FactionsRepository } from "#src/modules/factions/domain/repository/FactionsRepository";
import { PublishFactionChangesHandler } from "#src/modules/factions/events/PublishFactionChangesHandler";
import { FACTION_ASSET_ACTIONS } from "#src/modules/factions/history/TrackedFaction";
import { CreateFactionController } from "#src/modules/factions/http/controller/CreateFactionController";
import { DeleteFactionController } from "#src/modules/factions/http/controller/DeleteFactionController";
import { GetFactionController } from "#src/modules/factions/http/controller/GetFactionController";
import { GetFactionUsagesController } from "#src/modules/factions/http/controller/GetFactionUsagesController";
import { ListFactionsController } from "#src/modules/factions/http/controller/ListFactionsController";
import { RestoreFactionController } from "#src/modules/factions/http/controller/RestoreFactionController";
import { UpdateFactionController } from "#src/modules/factions/http/controller/UpdateFactionController";
import { registerFactionsRoutes } from "#src/modules/factions/http/routes/v1/FactionsRoutes";
import { factionsPermissionDefinitions } from "#src/modules/factions/permissions/FactionsPermissions";
import { purgeCampaignFactions } from "#src/modules/factions/purge/purgeCampaignFactions";
import { FACTION_RELATIONSHIP, MEMBER_OF } from "#src/modules/factions/service/factionRelations";
import { FactionsService } from "#src/modules/factions/service/FactionsService";
import { registerFactionImport } from "#src/modules/factions/imports/factionImport";
import { CreateFactionUseCase } from "#src/modules/factions/useCase/CreateFactionUseCase";
import { DeleteFactionUseCase } from "#src/modules/factions/useCase/DeleteFactionUseCase";
import { GetFactionUsagesUseCase } from "#src/modules/factions/useCase/GetFactionUsagesUseCase";
import { GetFactionUseCase } from "#src/modules/factions/useCase/GetFactionUseCase";
import { ListFactionsUseCase } from "#src/modules/factions/useCase/ListFactionsUseCase";
import { RestoreFactionUseCase } from "#src/modules/factions/useCase/RestoreFactionUseCase";
import { UpdateFactionUseCase } from "#src/modules/factions/useCase/UpdateFactionUseCase";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { factions } from "#src/modules/factions/domain/entities/FactionsTable";

async function registerFactionsModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("factions", factionsPermissionDefinitions);

  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const assetLinks = container.dependencies.require<AssetLinksModuleDependencies>(ASSET_LINKS_MODULE_DEPENDENCIES);
  const history = container.requirePort("history");
  const assetsService = assets.service;
  const service = new FactionsService(
    container.db,
    container.transactionManager,
    new FactionsRepository(),
    assetsService,
    assetLinks.service,
    campaigns.access,
  );

  const listFactions = new ListFactionsUseCase(service, assetsService);
  container.dependencies.set<FactionsModuleDependencies>(FACTIONS_MODULE_DEPENDENCIES, { service, useCases: { listFactions } });
  history.register(service.trackedFaction);
  assetLinks.service.relations.register(MEMBER_OF);
  assetLinks.service.relations.register(FACTION_RELATIONSHIP);
  // Players learn of a faction through a content share, which shows its player view.
  assetsService.registerContentType({
    assetType: "FACTION",
    kind: "STORY",
    texts: FACTION_TEXTS,
    playerView: {
      schema: FactionPlayerViewSchema,
      load: (input, db) => service.loadPlayerView(input, db),
    },
    editRoutes: (input, db) => service.findEditRoutes(input, db),
    revertibleActions: FACTION_ASSET_ACTIONS,
  });
  container.ports.eventBus.register(new PublishFactionChangesHandler(container.ports.realtime));
  campaigns.purge.register({ module: "factions", purge: purgeCampaignFactions });

  const createFactionUseCase = new CreateFactionUseCase(history, service.writer, service);
  const updateFactionUseCase = new UpdateFactionUseCase(history, service.writer, service);

  app.register(async (factionsApp) => {
    registerFactionsRoutes(factionsApp, {
      listFactionsController: new ListFactionsController(listFactions),
      createFactionController: new CreateFactionController(
        createFactionUseCase,
      ),
      getFactionController: new GetFactionController(new GetFactionUseCase(service, assetsService)),
      updateFactionController: new UpdateFactionController(
        updateFactionUseCase,
      ),
      deleteFactionController: new DeleteFactionController(
        new DeleteFactionUseCase(history, service.writer, service),
      ),
      restoreFactionController: new RestoreFactionController(
        new RestoreFactionUseCase(history, service.writer, service),
      ),
      getFactionUsagesController: new GetFactionUsagesController(
        new GetFactionUsagesUseCase(service, assetsService, assetLinks.service),
      ),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("factions", "factions", factions, { content: true }));
  registerFactionImport(importExport, service, { create: createFactionUseCase, update: updateFactionUseCase });
}

export const FACTIONS_MODULE_DEPENDENCIES = "factions.module.dependencies";

/** For modules that follow a faction to its seat (the group's reputation). */
export type FactionsModuleDependencies = {
  service: PublicService<FactionsService>;
  useCases: { listFactions: ListFactionsUseCase };
};

export const factionsModule: AppModule = {
  name: "factions",
  dependencies: ["system", "auth", "history", "campaigns", "import-export", "assets", "asset-links"],
  register: registerFactionsModule,
};
