import { QUEST_TEXTS } from "#src/modules/quests/domain/texts";
import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import type { PublicService } from "#core/app/publicService";
import {
  ASSET_LINKS_MODULE_DEPENDENCIES,
  type AssetLinksModuleDependencies,
} from "#src/modules/asset-links/index";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { QuestPlayerViewSchema } from "#src/modules/quests/domain/dto/ResponseQuestDto";
import { QuestsRepository } from "#src/modules/quests/domain/repository/QuestsRepository";
import { PublishQuestChangesHandler } from "#src/modules/quests/events/PublishQuestChangesHandler";
import { QUEST_ASSET_ACTIONS } from "#src/modules/quests/history/TrackedQuest";
import { ChangeQuestStateController } from "#src/modules/quests/http/controller/ChangeQuestStateController";
import { CreateQuestController } from "#src/modules/quests/http/controller/CreateQuestController";
import { DeleteQuestController } from "#src/modules/quests/http/controller/DeleteQuestController";
import { GetQuestController } from "#src/modules/quests/http/controller/GetQuestController";
import { GetQuestUsagesController } from "#src/modules/quests/http/controller/GetQuestUsagesController";
import { ListQuestsController } from "#src/modules/quests/http/controller/ListQuestsController";
import { RerunQuestController } from "#src/modules/quests/http/controller/RerunQuestController";
import { RestoreQuestController } from "#src/modules/quests/http/controller/RestoreQuestController";
import { UpdateQuestController } from "#src/modules/quests/http/controller/UpdateQuestController";
import { registerQuestsRoutes } from "#src/modules/quests/http/routes/v1/QuestsRoutes";
import { questsPermissionDefinitions } from "#src/modules/quests/permissions/QuestsPermissions";
import { purgeCampaignQuests } from "#src/modules/quests/purge/purgeCampaignQuests";
import { QuestsService } from "#src/modules/quests/service/QuestsService";
import { ChangeQuestStateUseCase } from "#src/modules/quests/useCase/ChangeQuestStateUseCase";
import { registerQuestImport } from "#src/modules/quests/imports/questImport";
import { CreateQuestUseCase } from "#src/modules/quests/useCase/CreateQuestUseCase";
import { DeleteQuestUseCase } from "#src/modules/quests/useCase/DeleteQuestUseCase";
import { GetQuestUsagesUseCase } from "#src/modules/quests/useCase/GetQuestUsagesUseCase";
import { GetQuestUseCase } from "#src/modules/quests/useCase/GetQuestUseCase";
import { ListQuestsUseCase } from "#src/modules/quests/useCase/ListQuestsUseCase";
import { RerunQuestUseCase } from "#src/modules/quests/useCase/RerunQuestUseCase";
import { RestoreQuestUseCase } from "#src/modules/quests/useCase/RestoreQuestUseCase";
import { UpdateQuestUseCase } from "#src/modules/quests/useCase/UpdateQuestUseCase";
import { REPUTATION_MODULE_DEPENDENCIES, type ReputationModuleDependencies } from "#src/modules/reputation/index";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { quests } from "#src/modules/quests/domain/entities/QuestsTable";

export const QUESTS_MODULE_DEPENDENCIES = "quests.module.dependencies";

/** For the game table: the states conditions ask for. */
export type QuestsModuleDependencies = {
  service: PublicService<QuestsService>;
  useCases: { listQuests: ListQuestsUseCase };
};

async function registerQuestsModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("quests", questsPermissionDefinitions);

  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const assetLinks = container.dependencies.require<AssetLinksModuleDependencies>(ASSET_LINKS_MODULE_DEPENDENCIES);
  const reputation = container.dependencies.require<ReputationModuleDependencies>(REPUTATION_MODULE_DEPENDENCIES);
  const history = container.requirePort("history");
  const assetsService = assets.service;
  const service = new QuestsService(
    container.db,
    container.transactionManager,
    new QuestsRepository(),
    assetsService,
    reputation.service,
    campaigns.access,
  );

  history.register(service.trackedQuest);
  // Players learn of a quest through a content share, which shows its player view.
  assetsService.registerContentType({
    assetType: "QUEST",
    kind: "STORY",
    texts: QUEST_TEXTS,
    playerView: {
      schema: QuestPlayerViewSchema,
      load: (input, db) => service.loadPlayerView(input, db),
    },
    editRoutes: (input, db) => service.findEditRoutes(input, db),
    revertibleActions: QUEST_ASSET_ACTIONS,
    references: (asset, db) => service.listContentReferences(asset, db),
    verify: (asset, db) => service.verifyContent(asset, db),
    // Quest items and rewards keep their items in use.
    usesContent: true,
  });
  container.ports.eventBus.register(new PublishQuestChangesHandler(container.ports.realtime));
  const listQuests = new ListQuestsUseCase(service, assetsService);
  container.dependencies.set<QuestsModuleDependencies>(QUESTS_MODULE_DEPENDENCIES, { service, useCases: { listQuests } });
  campaigns.purge.register({ module: "quests", purge: purgeCampaignQuests });

  const createQuestUseCase = new CreateQuestUseCase(history, service.writer, service);
  const updateQuestUseCase = new UpdateQuestUseCase(history, service.writer, service);

  app.register(async (questsApp) => {
    registerQuestsRoutes(questsApp, {
      listQuestsController: new ListQuestsController(listQuests),
      createQuestController: new CreateQuestController(createQuestUseCase),
      getQuestController: new GetQuestController(new GetQuestUseCase(service, assetsService)),
      updateQuestController: new UpdateQuestController(updateQuestUseCase),
      deleteQuestController: new DeleteQuestController(new DeleteQuestUseCase(history, service.writer, service)),
      restoreQuestController: new RestoreQuestController(new RestoreQuestUseCase(history, service.writer, service)),
      getQuestUsagesController: new GetQuestUsagesController(
        new GetQuestUsagesUseCase(service, assetsService, assetLinks.service),
      ),
      changeQuestStateController: new ChangeQuestStateController(new ChangeQuestStateUseCase(history, service)),
      rerunQuestController: new RerunQuestController(new RerunQuestUseCase(history, service)),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("quests", "quests", quests, { content: true }));
  registerQuestImport(importExport, service, { create: createQuestUseCase, update: updateQuestUseCase });
}

export const questsModule: AppModule = {
  name: "quests",
  dependencies: ["system", "auth", "history", "campaigns", "import-export", "assets", "asset-links", "reputation"],
  register: registerQuestsModule,
};
