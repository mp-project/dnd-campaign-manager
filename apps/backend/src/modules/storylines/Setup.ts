import { STORYLINE_TEXTS, STORYLINE_SECTION_TEXTS } from "#src/modules/storylines/domain/texts";
import type { FastifyInstance } from "fastify";
import { registerStorylinePositionPart } from "#src/modules/storylines/imports/positionPart";
import { registerStorylineImport } from "#src/modules/storylines/imports/storylineImport";
import { z } from "zod";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import type { PublicService } from "#core/app/publicService";
import { ConflictError } from "#core/error/http/index";
import {
  ASSET_LINKS_MODULE_DEPENDENCIES,
  type AssetLinksModuleDependencies,
} from "#src/modules/asset-links/index";
import { AUDIO_MODULE_DEPENDENCIES, type AudioModuleDependencies } from "#src/modules/audio/index";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import {
  CAMPAIGN_STATE_MODULE_DEPENDENCIES,
  type CampaignStateModuleDependencies,
} from "#src/modules/campaign-state/index";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { StorylinesRepository } from "#src/modules/storylines/domain/repository/StorylinesRepository";
import { PublishStorylineChangesHandler } from "#src/modules/storylines/events/PublishStorylineChangesHandler";
import {
  STORYLINE_ASSET_ACTIONS,
  STORYLINE_SECTION_ASSET_ACTIONS,
} from "#src/modules/storylines/history/TrackedStoryline";
import { CreateStorylineController } from "#src/modules/storylines/http/controller/CreateStorylineController";
import { CreateStorylineSectionController } from "#src/modules/storylines/http/controller/CreateStorylineSectionController";
import { DeleteStorylineController } from "#src/modules/storylines/http/controller/DeleteStorylineController";
import { DeleteStorylineSectionController } from "#src/modules/storylines/http/controller/DeleteStorylineSectionController";
import { GetStorylineController } from "#src/modules/storylines/http/controller/GetStorylineController";
import { GetStorylineSectionController } from "#src/modules/storylines/http/controller/GetStorylineSectionController";
import { GetStorylineSectionUsagesController } from "#src/modules/storylines/http/controller/GetStorylineSectionUsagesController";
import { GetStorylineUsagesController } from "#src/modules/storylines/http/controller/GetStorylineUsagesController";
import { ListStorylineSectionsController } from "#src/modules/storylines/http/controller/ListStorylineSectionsController";
import { ListStorylinesController } from "#src/modules/storylines/http/controller/ListStorylinesController";
import { PurgeStorylineSectionController } from "#src/modules/storylines/http/controller/PurgeStorylineSectionController";
import { RestoreStorylineController } from "#src/modules/storylines/http/controller/RestoreStorylineController";
import { RestoreStorylineSectionController } from "#src/modules/storylines/http/controller/RestoreStorylineSectionController";
import { SaveStorylinePositionsController } from "#src/modules/storylines/http/controller/SaveStorylinePositionsController";
import { UpdateStorylineController } from "#src/modules/storylines/http/controller/UpdateStorylineController";
import { UpdateStorylineSectionController } from "#src/modules/storylines/http/controller/UpdateStorylineSectionController";
import { registerStorylineSectionsRoutes } from "#src/modules/storylines/http/routes/v1/StorylineSectionsRoutes";
import { registerStorylinesRoutes } from "#src/modules/storylines/http/routes/v1/StorylinesRoutes";
import { storylinesPermissionDefinitions } from "#src/modules/storylines/permissions/StorylinesPermissions";
import { purgeCampaignStorylines } from "#src/modules/storylines/purge/purgeCampaignStorylines";
import { StorylinesService } from "#src/modules/storylines/service/StorylinesService";
import { CreateStorylineSectionUseCase } from "#src/modules/storylines/useCase/CreateStorylineSectionUseCase";
import { CreateStorylineUseCase } from "#src/modules/storylines/useCase/CreateStorylineUseCase";
import { DeleteStorylineSectionUseCase } from "#src/modules/storylines/useCase/DeleteStorylineSectionUseCase";
import { DeleteStorylineUseCase } from "#src/modules/storylines/useCase/DeleteStorylineUseCase";
import { GetStorylineSectionUsagesUseCase } from "#src/modules/storylines/useCase/GetStorylineSectionUsagesUseCase";
import { GetStorylineSectionUseCase } from "#src/modules/storylines/useCase/GetStorylineSectionUseCase";
import { GetStorylineUsagesUseCase } from "#src/modules/storylines/useCase/GetStorylineUsagesUseCase";
import { GetStorylineUseCase } from "#src/modules/storylines/useCase/GetStorylineUseCase";
import { ListStorylineSectionsUseCase } from "#src/modules/storylines/useCase/ListStorylineSectionsUseCase";
import { ListStorylinesUseCase } from "#src/modules/storylines/useCase/ListStorylinesUseCase";
import { PurgeStorylineSectionUseCase } from "#src/modules/storylines/useCase/PurgeStorylineSectionUseCase";
import { RestoreStorylineSectionUseCase } from "#src/modules/storylines/useCase/RestoreStorylineSectionUseCase";
import { RestoreStorylineUseCase } from "#src/modules/storylines/useCase/RestoreStorylineUseCase";
import { SaveStorylinePositionsUseCase } from "#src/modules/storylines/useCase/SaveStorylinePositionsUseCase";
import { UpdateStorylineSectionUseCase } from "#src/modules/storylines/useCase/UpdateStorylineSectionUseCase";
import { UpdateStorylineUseCase } from "#src/modules/storylines/useCase/UpdateStorylineUseCase";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { storylineSectionPositions, storylineSections, storylines } from "#src/modules/storylines/domain/entities/StorylinesTable";

/**
 * Storylines are the game master's planning: kind `STORY` (they will reach players through play, not
 * through releases), but nothing of them is shared yet, so they have no player view.
 */
const notShared = {
  playerView: { schema: z.strictObject({}), load: async () => null },
  assertShareable: async () => {
    throw new ConflictError("Storylines and their scenes are not shared", { reason: "notShareable" });
  },
};

export const STORYLINES_MODULE_DEPENDENCIES = "storylines.module.dependencies";

/** For the game table: a storyline's scenes and ways as they are played. */
export type StorylinesModuleDependencies = {
  service: PublicService<StorylinesService>;
  useCases: {
    listStorylineSections: ListStorylineSectionsUseCase;
    getStoryline: GetStorylineUseCase;
    getStorylineSection: GetStorylineSectionUseCase;
  };
};

async function registerStorylinesModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("storylines", storylinesPermissionDefinitions);

  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const assetLinks = container.dependencies.require<AssetLinksModuleDependencies>(ASSET_LINKS_MODULE_DEPENDENCIES);
  const campaignState = container.dependencies.require<CampaignStateModuleDependencies>(CAMPAIGN_STATE_MODULE_DEPENDENCIES);
  const audio = container.dependencies.require<AudioModuleDependencies>(AUDIO_MODULE_DEPENDENCIES);
  const history = container.requirePort("history");
  const assetsService = assets.service;
  const service = new StorylinesService(
    container.db,
    container.transactionManager,
    new StorylinesRepository(),
    assetsService,
    campaigns.access,
    campaignState.service,
    audio.service,
  );

  history.register(service.trackedStoryline);
  history.register(service.trackedSection);
  assetsService.registerContentType({
    assetType: "STORYLINE",
    kind: "STORY",
    texts: STORYLINE_TEXTS,
    ...notShared,
    editRoutes: (input, db) => service.findStorylineEditRoutes(input, db),
    revertibleActions: STORYLINE_ASSET_ACTIONS,
    verify: (asset, db) => service.verifyStorylineContent(asset, db),
  });
  assetsService.registerContentType({
    assetType: "STORYLINE_SECTION",
    kind: "STORY",
    texts: STORYLINE_SECTION_TEXTS,
    ...notShared,
    editRoutes: (input, db) => service.findSectionEditRoutes(input, db),
    revertibleActions: STORYLINE_SECTION_ASSET_ACTIONS,
    references: (asset, db) => service.listSectionReferences(asset, db),
    verify: (asset, db) => service.verifySectionContent(asset, db),
    // The items its effects suggest stay in use.
    usesContent: true,
  });
  // A scene leaves only while no connection of its storyline touches it.
  assetsService.registerArchiveGuard({
    name: "storylines.sectionConnections",
    assertCanArchive: (asset, db) => service.assertSectionUnconnected(asset, db, { whileStorylineActive: true }),
  });
  assetsService.registerDeleteGuard({
    name: "storylines.sectionConnections",
    assertCanDelete: (asset, db) => service.assertSectionUnconnected(asset, db, { whileStorylineActive: false }),
  });
  // A flag a storyline's conditions or a scene's effects name can't be deleted.
  campaignState.service.registerFlagUsage((tx, campaignId, flagId) => service.storylinesNamingFlag(tx, campaignId, flagId));
  container.ports.eventBus.register(new PublishStorylineChangesHandler(container.ports.realtime));
  const listStorylineSections = new ListStorylineSectionsUseCase(service, assetsService);
  const getStoryline = new GetStorylineUseCase(service, assetsService);
  const getStorylineSection = new GetStorylineSectionUseCase(service, assetsService);
  container.dependencies.set<StorylinesModuleDependencies>(STORYLINES_MODULE_DEPENDENCIES, {
    service,
    useCases: { listStorylineSections, getStoryline, getStorylineSection },
  });
  campaigns.purge.register({ module: "storylines", purge: purgeCampaignStorylines });
  audio.service.registerMusicUsage((db, input) => service.repository.listNamingMusic(db, input));

  const { storylineWriter, sectionWriter } = service;

  app.register(async (storylinesApp) => {
    registerStorylineSectionsRoutes(storylinesApp, {
      listStorylineSectionsController: new ListStorylineSectionsController(listStorylineSections),
      createStorylineSectionController: new CreateStorylineSectionController(
        new CreateStorylineSectionUseCase(history, sectionWriter, service),
      ),
      getStorylineSectionController: new GetStorylineSectionController(getStorylineSection),
      updateStorylineSectionController: new UpdateStorylineSectionController(
        new UpdateStorylineSectionUseCase(history, sectionWriter, service),
      ),
      deleteStorylineSectionController: new DeleteStorylineSectionController(
        new DeleteStorylineSectionUseCase(history, sectionWriter, service),
      ),
      restoreStorylineSectionController: new RestoreStorylineSectionController(
        new RestoreStorylineSectionUseCase(history, sectionWriter, service),
      ),
      purgeStorylineSectionController: new PurgeStorylineSectionController(new PurgeStorylineSectionUseCase(history, service)),
      getStorylineSectionUsagesController: new GetStorylineSectionUsagesController(
        new GetStorylineSectionUsagesUseCase(service, assetsService, assetLinks.service),
      ),
    });
    registerStorylinesRoutes(storylinesApp, {
      listStorylinesController: new ListStorylinesController(new ListStorylinesUseCase(service, assetsService)),
      createStorylineController: new CreateStorylineController(new CreateStorylineUseCase(history, storylineWriter, service)),
      getStorylineController: new GetStorylineController(getStoryline),
      updateStorylineController: new UpdateStorylineController(new UpdateStorylineUseCase(history, storylineWriter, service)),
      deleteStorylineController: new DeleteStorylineController(new DeleteStorylineUseCase(history, storylineWriter, service)),
      restoreStorylineController: new RestoreStorylineController(new RestoreStorylineUseCase(history, storylineWriter, service)),
      getStorylineUsagesController: new GetStorylineUsagesController(
        new GetStorylineUsagesUseCase(service, assetsService, assetLinks.service),
      ),
      saveStorylinePositionsController: new SaveStorylinePositionsController(
        new SaveStorylinePositionsUseCase(service, container.ports.realtime),
      ),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("storylines", "storylines", storylines, { content: true }));
  importExport.exports.registerFile(
    tableFile("storylines", "storyline-sections", storylineSections, { content: true }),
  );
  importExport.exports.registerFile(tableFile("storylines", "storyline-section-positions", storylineSectionPositions));
  registerStorylineImport(importExport, service, {
    create: new CreateStorylineUseCase(history, storylineWriter, service),
    update: new UpdateStorylineUseCase(history, storylineWriter, service),
    createSection: new CreateStorylineSectionUseCase(history, sectionWriter, service),
    updateSection: new UpdateStorylineSectionUseCase(history, sectionWriter, service),
  });
  registerStorylinePositionPart(importExport, new SaveStorylinePositionsUseCase(service, container.ports.realtime));
}

export const storylinesModule: AppModule = {
  name: "storylines",
  dependencies: ["system", "auth", "history", "campaigns", "import-export", "campaign-state", "assets", "asset-links", "audio"],
  register: registerStorylinesModule,
};
