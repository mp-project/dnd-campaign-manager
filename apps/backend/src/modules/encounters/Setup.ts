import { ENCOUNTER_TEXTS } from "#src/modules/encounters/domain/texts";
import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import {
  ASSET_LINKS_MODULE_DEPENDENCIES,
  type AssetLinksModuleDependencies,
} from "#src/modules/asset-links/index";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import { AUDIO_MODULE_DEPENDENCIES, type AudioModuleDependencies } from "#src/modules/audio/index";
import {
  CAMPAIGN_SETTINGS_MODULE_DEPENDENCIES,
  type CampaignSettingsModuleDependencies,
} from "#src/modules/campaign-settings/index";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { EncounterPlayerViewSchema } from "#src/modules/encounters/domain/dto/ResponseEncounterDto";
import { EncountersRepository } from "#src/modules/encounters/domain/repository/EncountersRepository";
import { PublishEncounterChangesHandler } from "#src/modules/encounters/events/PublishEncounterChangesHandler";
import { ENCOUNTER_ASSET_ACTIONS } from "#src/modules/encounters/history/TrackedEncounter";
import { ChangeEncounterStateController } from "#src/modules/encounters/http/controller/ChangeEncounterStateController";
import { CreateEncounterController } from "#src/modules/encounters/http/controller/CreateEncounterController";
import { DeleteEncounterController } from "#src/modules/encounters/http/controller/DeleteEncounterController";
import { DuplicateEncounterController } from "#src/modules/encounters/http/controller/DuplicateEncounterController";
import { GetEncounterController } from "#src/modules/encounters/http/controller/GetEncounterController";
import { GetEncounterUsagesController } from "#src/modules/encounters/http/controller/GetEncounterUsagesController";
import { ListEncountersController } from "#src/modules/encounters/http/controller/ListEncountersController";
import { RestoreEncounterController } from "#src/modules/encounters/http/controller/RestoreEncounterController";
import { UpdateEncounterController } from "#src/modules/encounters/http/controller/UpdateEncounterController";
import { registerEncountersRoutes } from "#src/modules/encounters/http/routes/v1/EncountersRoutes";
import { encountersPermissionDefinitions } from "#src/modules/encounters/permissions/EncountersPermissions";
import { purgeCampaignEncounters } from "#src/modules/encounters/purge/purgeCampaignEncounters";
import { EncountersService } from "#src/modules/encounters/service/EncountersService";
import { ChangeEncounterStateUseCase } from "#src/modules/encounters/useCase/ChangeEncounterStateUseCase";
import { registerEncounterImport } from "#src/modules/encounters/imports/encounterImport";
import { CreateEncounterUseCase } from "#src/modules/encounters/useCase/CreateEncounterUseCase";
import { DeleteEncounterUseCase } from "#src/modules/encounters/useCase/DeleteEncounterUseCase";
import { DuplicateEncounterUseCase } from "#src/modules/encounters/useCase/DuplicateEncounterUseCase";
import { GetEncounterUsagesUseCase } from "#src/modules/encounters/useCase/GetEncounterUsagesUseCase";
import { GetEncounterUseCase } from "#src/modules/encounters/useCase/GetEncounterUseCase";
import { ListEncountersUseCase } from "#src/modules/encounters/useCase/ListEncountersUseCase";
import { RestoreEncounterUseCase } from "#src/modules/encounters/useCase/RestoreEncounterUseCase";
import { UpdateEncounterUseCase } from "#src/modules/encounters/useCase/UpdateEncounterUseCase";
import { MEDIA_MODULE_DEPENDENCIES, type MediaModuleDependencies } from "#src/modules/media/index";
import { MONSTERS_MODULE_DEPENDENCIES, type MonstersModuleDependencies } from "#src/modules/monsters/index";
import { REPUTATION_MODULE_DEPENDENCIES, type ReputationModuleDependencies } from "#src/modules/reputation/index";
import { RULESET_MODULE_DEPENDENCIES, type RulesetModuleDependencies } from "#src/modules/ruleset/index";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { encounters } from "#src/modules/encounters/domain/entities/EncountersTable";

export const ENCOUNTERS_MODULE_DEPENDENCIES = "encounters.module.dependencies";

/** For where content appears (`content-frame`). */
export type EncountersModuleDependencies = {
  useCases: { listEncounters: ListEncountersUseCase };
};

async function registerEncountersModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("encounters", encountersPermissionDefinitions);

  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const assetLinks = container.dependencies.require<AssetLinksModuleDependencies>(ASSET_LINKS_MODULE_DEPENDENCIES);
  const reputation = container.dependencies.require<ReputationModuleDependencies>(REPUTATION_MODULE_DEPENDENCIES);
  const monsters = container.dependencies.require<MonstersModuleDependencies>(MONSTERS_MODULE_DEPENDENCIES);
  const settings = container.dependencies.require<CampaignSettingsModuleDependencies>(CAMPAIGN_SETTINGS_MODULE_DEPENDENCIES);
  const rulesets = container.dependencies.require<RulesetModuleDependencies>(RULESET_MODULE_DEPENDENCIES);
  const media = container.dependencies.require<MediaModuleDependencies>(MEDIA_MODULE_DEPENDENCIES);
  const history = container.requirePort("history");
  const assetsService = assets.service;
  const audio = container.dependencies.require<AudioModuleDependencies>(AUDIO_MODULE_DEPENDENCIES);
  const service = new EncountersService(
    container.db,
    container.transactionManager,
    new EncountersRepository(),
    assetsService,
    reputation.service,
    monsters.service,
    settings.service,
    rulesets.service,
    campaigns.access,
    audio.service,
  );

  audio.service.registerMusicUsage((db, input) => service.repository.listNamingMusic(db, input));

  history.register(service.trackedEncounter);
  // Players learn of an encounter through a content share, which shows its player view (the frame).
  assetsService.registerContentType({
    assetType: "ENCOUNTER",
    kind: "STORY",
    texts: ENCOUNTER_TEXTS,
    playerView: {
      schema: EncounterPlayerViewSchema,
      load: (input, db) => service.loadPlayerView(input, db),
    },
    editRoutes: (input, db) => service.findEditRoutes(input, db),
    revertibleActions: ENCOUNTER_ASSET_ACTIONS,
    references: (asset, db) => service.listContentReferences(asset, db),
    verify: (asset, db) => service.verifyContent(asset, db),
    // The items of the reward stay in use.
    usesContent: true,
  });
  container.ports.eventBus.register(new PublishEncounterChangesHandler(container.ports.realtime));
  campaigns.purge.register({ module: "encounters", purge: purgeCampaignEncounters });

  const listEncounters = new ListEncountersUseCase(service, assetsService);
  const createEncounterUseCase = new CreateEncounterUseCase(history, service.writer, service);
  const updateEncounterUseCase = new UpdateEncounterUseCase(history, service.writer, service);

  container.dependencies.set<EncountersModuleDependencies>(ENCOUNTERS_MODULE_DEPENDENCIES, { useCases: { listEncounters } });

  app.register(async (encountersApp) => {
    registerEncountersRoutes(encountersApp, {
      listEncountersController: new ListEncountersController(listEncounters),
      createEncounterController: new CreateEncounterController(createEncounterUseCase),
      getEncounterController: new GetEncounterController(new GetEncounterUseCase(service, assetsService)),
      updateEncounterController: new UpdateEncounterController(updateEncounterUseCase),
      deleteEncounterController: new DeleteEncounterController(new DeleteEncounterUseCase(history, service.writer, service)),
      restoreEncounterController: new RestoreEncounterController(new RestoreEncounterUseCase(history, service.writer, service)),
      getEncounterUsagesController: new GetEncounterUsagesController(
        new GetEncounterUsagesUseCase(service, assetsService, assetLinks.service),
      ),
      changeEncounterStateController: new ChangeEncounterStateController(new ChangeEncounterStateUseCase(history, service)),
      duplicateEncounterController: new DuplicateEncounterController(
        new DuplicateEncounterUseCase(history, service.writer, service, assetsService, media.service),
      ),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("encounters", "encounters", encounters, { content: true }));
  registerEncounterImport(importExport, service, { create: createEncounterUseCase, update: updateEncounterUseCase });
}

export const encountersModule: AppModule = {
  name: "encounters",
  dependencies: [
    "system",
    "auth",
    "history",
    "campaigns",
    "import-export",
    "campaign-settings",
    "ruleset",
    "assets",
    "asset-links",
    "media",
    "monsters",
    "reputation",
    "audio",
  ],
  register: registerEncountersModule,
};
