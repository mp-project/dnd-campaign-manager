import type { FastifyInstance } from "fastify";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import { CAMPAIGN_STATE_MODULE_DEPENDENCIES, type CampaignStateModuleDependencies } from "#src/modules/campaign-state/index";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { CHARACTERS_MODULE_DEPENDENCIES, type CharactersModuleDependencies } from "#src/modules/characters/index";
import { IMPORT_EXPORT_MODULE_DEPENDENCIES, type ImportExportModuleDependencies, tableFile } from "#src/modules/import-export/index";
import { CONTENT_SHARES_MODULE_DEPENDENCIES, type ContentSharesModuleDependencies } from "#src/modules/content-shares/index";
import { MEDIA_MODULE_DEPENDENCIES, type MediaModuleDependencies } from "#src/modules/media/index";
import { QUESTS_MODULE_DEPENDENCIES, type QuestsModuleDependencies } from "#src/modules/quests/index";
import { REPUTATION_MODULE_DEPENDENCIES, type ReputationModuleDependencies } from "#src/modules/reputation/index";
import { SESSIONS_MODULE_DEPENDENCIES, type SessionsModuleDependencies } from "#src/modules/sessions/index";
import { STORYLINES_MODULE_DEPENDENCIES, type StorylinesModuleDependencies } from "#src/modules/storylines/index";
import { gameTableArrivals, gameTableVisits } from "#src/modules/game-table/domain/entities/GameTableTables";
import { GameTableRepository } from "#src/modules/game-table/domain/repository/GameTableRepository";
import { GetGameTableController } from "#src/modules/game-table/http/controller/GetGameTableController";
import { GetGameTableOpeningController } from "#src/modules/game-table/http/controller/GetGameTableOpeningController";
import { StartGameTableController } from "#src/modules/game-table/http/controller/StartGameTableController";
import { WithdrawStartController } from "#src/modules/game-table/http/controller/WithdrawStartController";
import { PauseGameTableController } from "#src/modules/game-table/http/controller/PauseGameTableController";
import { ITEMS_MODULE_DEPENDENCIES, type ItemsModuleDependencies } from "#src/modules/items/index";
import { ApplySceneEffectController } from "#src/modules/game-table/http/controller/ApplySceneEffectController";
import { ApplySceneEffectUseCase } from "#src/modules/game-table/useCase/ApplySceneEffectUseCase";
import { ChangePresentController } from "#src/modules/game-table/http/controller/ChangePresentController";
import { ChangeSceneController } from "#src/modules/game-table/http/controller/ChangeSceneController";
import { TakeSceneBackController } from "#src/modules/game-table/http/controller/TakeSceneBackController";
import { UpdateGameTableVisitController } from "#src/modules/game-table/http/controller/UpdateGameTableVisitController";
import { MoveCharactersController } from "#src/modules/game-table/http/controller/MoveCharactersController";
import { GetGameBoardController } from "#src/modules/game-table/http/controller/GetGameBoardController";
import { ShowOnBoardController } from "#src/modules/game-table/http/controller/ShowOnBoardController";
import { GetGameBoardUseCase } from "#src/modules/game-table/useCase/GetGameBoardUseCase";
import { ShowOnBoardUseCase } from "#src/modules/game-table/useCase/ShowOnBoardUseCase";
import { GetGameTableUseCase } from "#src/modules/game-table/useCase/GetGameTableUseCase";
import { GetGameTableOpeningUseCase } from "#src/modules/game-table/useCase/GetGameTableOpeningUseCase";
import { StartGameTableUseCase } from "#src/modules/game-table/useCase/StartGameTableUseCase";
import { WithdrawStartUseCase } from "#src/modules/game-table/useCase/WithdrawStartUseCase";
import { PauseGameTableUseCase } from "#src/modules/game-table/useCase/PauseGameTableUseCase";
import { ChangePresentUseCase } from "#src/modules/game-table/useCase/ChangePresentUseCase";
import { ChangeSceneUseCase } from "#src/modules/game-table/useCase/ChangeSceneUseCase";
import { TakeSceneBackUseCase } from "#src/modules/game-table/useCase/TakeSceneBackUseCase";
import { UpdateGameTableVisitUseCase } from "#src/modules/game-table/useCase/UpdateGameTableVisitUseCase";
import { MoveCharactersUseCase } from "#src/modules/game-table/useCase/MoveCharactersUseCase";
import { registerGameTableRoutes } from "#src/modules/game-table/http/routes/v1/GameTableRoutes";
import { registerArrivalPart } from "#src/modules/game-table/imports/arrivalPart";
import { registerVisitPart } from "#src/modules/game-table/imports/visitPart";
import { gameTablePermissionDefinitions } from "#src/modules/game-table/permissions/GameTablePermissions";
import { purgeCampaignGameTable } from "#src/modules/game-table/purge/purgeCampaignGameTable";
import { PublishSceneEffectHandler } from "#src/modules/game-table/events/PublishSceneEffectHandler";
import { GameTableService } from "#src/modules/game-table/service/GameTableService";

async function registerGameTableModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("game-table", gameTablePermissionDefinitions);

  const require = <T>(token: string) => container.dependencies.require<T>(token);
  const campaigns = require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const { service: sessions, useCases: sessionUseCases } = require<SessionsModuleDependencies>(SESSIONS_MODULE_DEPENDENCIES);
  const storylines = require<StorylinesModuleDependencies>(STORYLINES_MODULE_DEPENDENCIES);
  const campaignState = require<CampaignStateModuleDependencies>(CAMPAIGN_STATE_MODULE_DEPENDENCIES);
  const { service: assets } = require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const { service: contentShares } = require<ContentSharesModuleDependencies>(CONTENT_SHARES_MODULE_DEPENDENCIES);
  const { service: media } = require<MediaModuleDependencies>(MEDIA_MODULE_DEPENDENCIES);
  const history = container.requirePort("history");
  const repository = new GameTableRepository();
  const { realtime, eventBus } = container.ports;
  const service = new GameTableService(
    container.db,
    container.transactionManager,
    repository,
    {
      assets,
      sessions,
      storylines: storylines.service,
      campaignState: campaignState.service,
      quests: require<QuestsModuleDependencies>(QUESTS_MODULE_DEPENDENCIES).service,
      reputation: require<ReputationModuleDependencies>(REPUTATION_MODULE_DEPENDENCIES).service,
      characters: require<CharactersModuleDependencies>(CHARACTERS_MODULE_DEPENDENCIES).service,
      itemInstances: require<ItemsModuleDependencies>(ITEMS_MODULE_DEPENDENCIES).instances,
      contentShares,
      media,
      campaignAccess: campaigns.access,
    },
    eventBus,
  );
  assets.registerVisibilityProvider({
    name: "shownOnBoard",
    listed: false,
    visibleIds: (input) => repository.shownAssetIds(input.campaignId),
  });

  eventBus.register(new PublishSceneEffectHandler(realtime));
  campaigns.purge.register({ module: "game-table", purge: purgeCampaignGameTable });

  app.register(async (tableApp) => {
    registerGameTableRoutes(tableApp, {
      getGameTableController: new GetGameTableController(new GetGameTableUseCase(service)),
      getGameTableOpeningController: new GetGameTableOpeningController(
        new GetGameTableOpeningUseCase(service, { ...storylines.useCases, ...sessionUseCases, ...campaignState.useCases }),
      ),
      startGameTableController: new StartGameTableController(new StartGameTableUseCase(history, service, sessions)),
      withdrawStartController: new WithdrawStartController(new WithdrawStartUseCase(history, service, sessions)),
      pauseGameTableController: new PauseGameTableController(new PauseGameTableUseCase(service, realtime)),
      changePresentController: new ChangePresentController(new ChangePresentUseCase(service, realtime)),
      changeSceneController: new ChangeSceneController(new ChangeSceneUseCase(service, realtime)),
      takeSceneBackController: new TakeSceneBackController(new TakeSceneBackUseCase(service, realtime)),
      updateGameTableVisitController: new UpdateGameTableVisitController(new UpdateGameTableVisitUseCase(service, realtime)),
      applySceneEffectController: new ApplySceneEffectController(new ApplySceneEffectUseCase(history, service)),
      showOnBoardController: new ShowOnBoardController(new ShowOnBoardUseCase(service, realtime, assets)),
      getGameBoardController: new GetGameBoardController(
        new GetGameBoardUseCase(service, { assets, sessions, storylines: storylines.service, contentShares, media }),
      ),
      moveCharactersController: new MoveCharactersController(new MoveCharactersUseCase(service, realtime)),
    });
  });

  const importExport = require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("game-table", "game-table-visits", gameTableVisits));
  importExport.exports.registerFile(tableFile("game-table", "game-table-arrivals", gameTableArrivals));
  importExport.exports.exclude({
    module: "game-table",
    tables: ["game_table_runs"],
    reason: "Who sat at the table and the pauses of sessions; accounts stay with the campaign",
  });
  registerVisitPart(importExport, service.repository);
  registerArrivalPart(importExport, service.repository);
}

/**
 * The game table: a session while it is played, the playthrough of the campaign's storylines and
 * where its characters are. Players see its board: what the game master shows.
 */
export const gameTableModule: AppModule = {
  name: "game-table",
  dependencies: [
    "system",
    "auth",
    "history",
    "campaigns",
    "import-export",
    "assets",
    "media",
    "content-shares",
    "campaign-state",
    "quests",
    "reputation",
    "storylines",
    "items",
    "characters",
    "sessions",
  ],
  register: registerGameTableModule,
};
