import { MONSTER_TEXTS } from "#src/modules/monsters/domain/texts";
import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { PublicService } from "#core/app/publicService";
import type { AppModule } from "#core/app/moduleSystem";
import {
  ASSET_LINKS_MODULE_DEPENDENCIES,
  type AssetLinksModuleDependencies,
} from "#src/modules/asset-links/index";
import { ACTORS_MODULE_DEPENDENCIES, type ActorsModuleDependencies } from "#src/modules/actors/index";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { MEDIA_MODULE_DEPENDENCIES, type MediaModuleDependencies } from "#src/modules/media/index";
import { MonsterPlayerViewSchema } from "#src/modules/monsters/domain/dto/ResponseMonsterDto";
import { MonstersRepository } from "#src/modules/monsters/domain/repository/MonstersRepository";
import { PublishMonsterChangesHandler } from "#src/modules/monsters/events/PublishMonsterChangesHandler";
import { MONSTER_ASSET_ACTIONS } from "#src/modules/monsters/history/TrackedMonster";
import { CreateMonsterController } from "#src/modules/monsters/http/controller/CreateMonsterController";
import { DuplicateMonsterController } from "#src/modules/monsters/http/controller/DuplicateMonsterController";
import { DeleteMonsterController } from "#src/modules/monsters/http/controller/DeleteMonsterController";
import { GetMonsterController } from "#src/modules/monsters/http/controller/GetMonsterController";
import { GetMonsterUsagesController } from "#src/modules/monsters/http/controller/GetMonsterUsagesController";
import { ListMonstersController } from "#src/modules/monsters/http/controller/ListMonstersController";
import { RestoreMonsterController } from "#src/modules/monsters/http/controller/RestoreMonsterController";
import { UpdateMonsterController } from "#src/modules/monsters/http/controller/UpdateMonsterController";
import { registerMonstersRoutes } from "#src/modules/monsters/http/routes/v1/MonstersRoutes";
import { monstersPermissionDefinitions } from "#src/modules/monsters/permissions/MonstersPermissions";
import { purgeCampaignMonsters } from "#src/modules/monsters/purge/purgeCampaignMonsters";
import { MonstersService } from "#src/modules/monsters/service/MonstersService";
import { registerMonsterImport } from "#src/modules/monsters/imports/monsterImport";
import { CreateMonsterUseCase } from "#src/modules/monsters/useCase/CreateMonsterUseCase";
import { DuplicateMonsterUseCase } from "#src/modules/monsters/useCase/DuplicateMonsterUseCase";
import { DeleteMonsterUseCase } from "#src/modules/monsters/useCase/DeleteMonsterUseCase";
import { GetMonsterUsagesUseCase } from "#src/modules/monsters/useCase/GetMonsterUsagesUseCase";
import { GetMonsterUseCase } from "#src/modules/monsters/useCase/GetMonsterUseCase";
import { ListMonstersUseCase } from "#src/modules/monsters/useCase/ListMonstersUseCase";
import { RestoreMonsterUseCase } from "#src/modules/monsters/useCase/RestoreMonsterUseCase";
import { UpdateMonsterUseCase } from "#src/modules/monsters/useCase/UpdateMonsterUseCase";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { monsters } from "#src/modules/monsters/domain/entities/MonstersTable";

export const MONSTERS_MODULE_DEPENDENCIES = "monsters.module.dependencies";

/** For modules that use monsters (encounters count their experience). */
export type MonstersModuleDependencies = {
  service: PublicService<MonstersService>;
};

async function registerMonstersModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("monsters", monstersPermissionDefinitions);

  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const assetLinks = container.dependencies.require<AssetLinksModuleDependencies>(ASSET_LINKS_MODULE_DEPENDENCIES);
  const actors = container.dependencies.require<ActorsModuleDependencies>(ACTORS_MODULE_DEPENDENCIES);
  const media = container.dependencies.require<MediaModuleDependencies>(MEDIA_MODULE_DEPENDENCIES);
  const history = container.requirePort("history");
  const assetsService = assets.service;
  const service = new MonstersService(
    container.db,
    container.transactionManager,
    new MonstersRepository(),
    assetsService,
    actors.service,
    campaigns.access,
  );

  history.register(service.trackedMonster);
  // Players learn of a monster through a content share, which shows as much as its knowledge level reveals.
  assetsService.registerContentType({
    assetType: "MONSTER",
    kind: "STORY",
    texts: MONSTER_TEXTS,
    playerView: {
      schema: MonsterPlayerViewSchema,
      load: (input, db) => service.loadPlayerView(input, db),
    },
    editRoutes: (input, db) => service.findEditRoutes(input, db),
    revertibleActions: MONSTER_ASSET_ACTIONS,
    references: (asset, db) => service.listContentReferences(asset, db),
    verify: (asset, db) => service.verifyContent(asset, db),
    // Loot keeps its items in use.
    usesContent: true,
  });
  container.ports.eventBus.register(new PublishMonsterChangesHandler(container.ports.realtime));
  container.dependencies.set<MonstersModuleDependencies>(MONSTERS_MODULE_DEPENDENCIES, { service });
  campaigns.purge.register({ module: "monsters", purge: purgeCampaignMonsters });

  const createMonsterUseCase = new CreateMonsterUseCase(history, service.writer, service);
  const updateMonsterUseCase = new UpdateMonsterUseCase(history, service.writer, service);

  app.register(async (monstersApp) => {
    registerMonstersRoutes(monstersApp, {
      listMonstersController: new ListMonstersController(new ListMonstersUseCase(service, assetsService)),
      createMonsterController: new CreateMonsterController(
        createMonsterUseCase,
      ),
      getMonsterController: new GetMonsterController(new GetMonsterUseCase(service, assetsService)),
      updateMonsterController: new UpdateMonsterController(
        updateMonsterUseCase,
      ),
      deleteMonsterController: new DeleteMonsterController(
        new DeleteMonsterUseCase(history, service.writer, service),
      ),
      restoreMonsterController: new RestoreMonsterController(
        new RestoreMonsterUseCase(history, service.writer, service),
      ),
      duplicateMonsterController: new DuplicateMonsterController(
        new DuplicateMonsterUseCase(history, service.writer, service, assetsService, media.service),
      ),
      getMonsterUsagesController: new GetMonsterUsagesController(
        new GetMonsterUsagesUseCase(service, assetsService, assetLinks.service),
      ),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("monsters", "monsters", monsters, { content: true }));
  registerMonsterImport(importExport, service, actors.service, { create: createMonsterUseCase, update: updateMonsterUseCase });
}

export const monstersModule: AppModule = {
  name: "monsters",
  dependencies: ["system", "auth", "history", "campaigns", "import-export", "assets", "asset-links", "media", "actors"],
  register: registerMonstersModule,
};
