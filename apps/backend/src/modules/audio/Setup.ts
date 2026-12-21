import { ConflictError } from "#core/error/http/index";
import { registerAudioImport } from "#src/modules/audio/imports/audioImport";
import type { PublicService } from "#core/app/publicService";
import type { FastifyInstance } from "fastify";
import { z } from "zod";

import type { AppContainer } from "#core/app/container";
import type { AppModule } from "#core/app/moduleSystem";
import {
  ASSET_LINKS_MODULE_DEPENDENCIES,
  type AssetLinksModuleDependencies,
} from "#src/modules/asset-links/index";
import { ASSETS_MODULE_DEPENDENCIES, type AssetsModuleDependencies } from "#src/modules/assets/index";
import { PlaylistsRepository } from "#src/modules/audio/domain/repository/PlaylistsRepository";
import { SoundsRepository } from "#src/modules/audio/domain/repository/SoundsRepository";
import { PublishAudioChangesHandler } from "#src/modules/audio/events/PublishAudioChangesHandler";
import { PLAYLIST_ASSET_ACTIONS, SOUND_ASSET_ACTIONS } from "#src/modules/audio/history/TrackedAudio";
import { CreatePlaylistController } from "#src/modules/audio/http/controller/CreatePlaylistController";
import { CreateSoundController } from "#src/modules/audio/http/controller/CreateSoundController";
import { DeletePlaylistController } from "#src/modules/audio/http/controller/DeletePlaylistController";
import { DeleteSoundController } from "#src/modules/audio/http/controller/DeleteSoundController";
import { GetPlaylistController } from "#src/modules/audio/http/controller/GetPlaylistController";
import { GetPlaylistUsagesController } from "#src/modules/audio/http/controller/GetPlaylistUsagesController";
import { GetSoundController } from "#src/modules/audio/http/controller/GetSoundController";
import { GetSoundUsagesController } from "#src/modules/audio/http/controller/GetSoundUsagesController";
import { ListPlaylistsController } from "#src/modules/audio/http/controller/ListPlaylistsController";
import { ListSoundsController } from "#src/modules/audio/http/controller/ListSoundsController";
import { RestorePlaylistController } from "#src/modules/audio/http/controller/RestorePlaylistController";
import { RestoreSoundController } from "#src/modules/audio/http/controller/RestoreSoundController";
import { UpdatePlaylistController } from "#src/modules/audio/http/controller/UpdatePlaylistController";
import { UpdateSoundController } from "#src/modules/audio/http/controller/UpdateSoundController";
import { registerAudioRoutes } from "#src/modules/audio/http/routes/v1/AudioRoutes";
import { audioPermissionDefinitions } from "#src/modules/audio/permissions/AudioPermissions";
import { purgeCampaignAudio } from "#src/modules/audio/purge/purgeCampaignAudio";
import { AudioService } from "#src/modules/audio/service/AudioService";
import { CreatePlaylistUseCase } from "#src/modules/audio/useCase/CreatePlaylistUseCase";
import { CreateSoundUseCase } from "#src/modules/audio/useCase/CreateSoundUseCase";
import { DeletePlaylistUseCase } from "#src/modules/audio/useCase/DeletePlaylistUseCase";
import { DeleteSoundUseCase } from "#src/modules/audio/useCase/DeleteSoundUseCase";
import { GetPlaylistUsagesUseCase } from "#src/modules/audio/useCase/GetPlaylistUsagesUseCase";
import { GetPlaylistUseCase } from "#src/modules/audio/useCase/GetPlaylistUseCase";
import { GetSoundUsagesUseCase } from "#src/modules/audio/useCase/GetSoundUsagesUseCase";
import { GetSoundUseCase } from "#src/modules/audio/useCase/GetSoundUseCase";
import { ListPlaylistsUseCase } from "#src/modules/audio/useCase/ListPlaylistsUseCase";
import { ListSoundsUseCase } from "#src/modules/audio/useCase/ListSoundsUseCase";
import { RestorePlaylistUseCase } from "#src/modules/audio/useCase/RestorePlaylistUseCase";
import { RestoreSoundUseCase } from "#src/modules/audio/useCase/RestoreSoundUseCase";
import { UpdatePlaylistUseCase } from "#src/modules/audio/useCase/UpdatePlaylistUseCase";
import { UpdateSoundUseCase } from "#src/modules/audio/useCase/UpdateSoundUseCase";
import { CAMPAIGNS_MODULE_DEPENDENCIES, type CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { MEDIA_MODULE_DEPENDENCIES, type MediaModuleDependencies } from "#src/modules/media/index";
import {
  IMPORT_EXPORT_MODULE_DEPENDENCIES,
  type ImportExportModuleDependencies,
  tableFile,
} from "#src/modules/import-export/index";
import { playlists, sounds } from "#src/modules/audio/domain/entities/AudioTables";

/**
 * Playlists and sounds are the game master's: they play on their device, so nothing of them is
 * shared yet (players hear along with the game table).
 */
const notShared = {
  playerView: { schema: z.strictObject({}), load: async () => null },
  assertShareable: async () => {
    throw new ConflictError("Playlists and sounds are not shared", { reason: "notShareable" });
  },
};

async function registerAudioModule(app: FastifyInstance, container: AppContainer): Promise<void> {
  container.ports.permissionService.registerDefinitions("audio", audioPermissionDefinitions);

  const assets = container.dependencies.require<AssetsModuleDependencies>(ASSETS_MODULE_DEPENDENCIES);
  const campaigns = container.dependencies.require<CampaignsModuleDependencies>(CAMPAIGNS_MODULE_DEPENDENCIES);
  const assetLinks = container.dependencies.require<AssetLinksModuleDependencies>(ASSET_LINKS_MODULE_DEPENDENCIES);
  const media = container.dependencies.require<MediaModuleDependencies>(MEDIA_MODULE_DEPENDENCIES);
  const history = container.requirePort("history");
  const assetsService = assets.service;
  const service = new AudioService(
    container.db,
    container.transactionManager,
    { playlists: new PlaylistsRepository(), sounds: new SoundsRepository() },
    assetsService,
    media.service,
    campaigns.access,
  );

  container.dependencies.set<AudioModuleDependencies>(AUDIO_MODULE_DEPENDENCIES, { service });
  history.register(service.trackedPlaylist);
  history.register(service.trackedSound);
  assetsService.registerContentType({
    assetType: "PLAYLIST",
    kind: "STORY",
    ...notShared,
    editRoutes: (input, db) => service.findPlaylistEditRoutes(input, db),
    revertibleActions: PLAYLIST_ASSET_ACTIONS,
  });
  assetsService.registerContentType({
    assetType: "SOUND",
    kind: "STORY",
    ...notShared,
    editRoutes: (input, db) => service.findSoundEditRoutes(input, db),
    revertibleActions: SOUND_ASSET_ACTIONS,
  });
  // "Kommt vor in": scenes, storylines, places and encounters naming the playlist or sound in a field.
  assetLinks.service.registerUsageProvider({
    name: "audio",
    group: "typedUsages",
    listUsages: (input, db) => service.listMusicUsages(input, db),
  });
  container.ports.eventBus.register(new PublishAudioChangesHandler(container.ports.realtime));
  campaigns.purge.register({ module: "audio", purge: purgeCampaignAudio });

  const { playlistWriter, soundWriter } = service;

  app.register(async (audioApp) => {
    registerAudioRoutes(audioApp, {
      listPlaylistsController: new ListPlaylistsController(new ListPlaylistsUseCase(service, assetsService)),
      createPlaylistController: new CreatePlaylistController(new CreatePlaylistUseCase(history, playlistWriter, service)),
      getPlaylistController: new GetPlaylistController(new GetPlaylistUseCase(service, assetsService)),
      updatePlaylistController: new UpdatePlaylistController(new UpdatePlaylistUseCase(history, playlistWriter, service)),
      deletePlaylistController: new DeletePlaylistController(new DeletePlaylistUseCase(history, playlistWriter, service)),
      restorePlaylistController: new RestorePlaylistController(
        new RestorePlaylistUseCase(history, playlistWriter, service),
      ),
      getPlaylistUsagesController: new GetPlaylistUsagesController(
        new GetPlaylistUsagesUseCase(service, assetsService, assetLinks.service),
      ),
      listSoundsController: new ListSoundsController(new ListSoundsUseCase(service, assetsService)),
      createSoundController: new CreateSoundController(new CreateSoundUseCase(history, soundWriter, service)),
      getSoundController: new GetSoundController(new GetSoundUseCase(service, assetsService)),
      updateSoundController: new UpdateSoundController(new UpdateSoundUseCase(history, soundWriter, service)),
      deleteSoundController: new DeleteSoundController(new DeleteSoundUseCase(history, soundWriter, service)),
      restoreSoundController: new RestoreSoundController(new RestoreSoundUseCase(history, soundWriter, service)),
      getSoundUsagesController: new GetSoundUsagesController(
        new GetSoundUsagesUseCase(service, assetsService, assetLinks.service),
      ),
    });
  });

  const importExport = container.dependencies.require<ImportExportModuleDependencies>(IMPORT_EXPORT_MODULE_DEPENDENCIES);
  importExport.exports.registerFile(tableFile("audio", "playlists", playlists, { content: true }));
  importExport.exports.registerFile(tableFile("audio", "sounds", sounds, { content: true }));
  registerAudioImport(importExport, service.repository, {
    createPlaylist: new CreatePlaylistUseCase(history, playlistWriter, service),
    updatePlaylist: new UpdatePlaylistUseCase(history, playlistWriter, service),
    createSound: new CreateSoundUseCase(history, soundWriter, service),
    updateSound: new UpdateSoundUseCase(history, soundWriter, service),
  });
}

export const AUDIO_MODULE_DEPENDENCIES = "audio.module.dependencies";

/** For modules whose fields name playlists and sounds (scenes, storylines, places, encounters). */
export type AudioModuleDependencies = {
  service: PublicService<AudioService>;
};

export const audioModule: AppModule = {
  name: "audio",
  dependencies: ["system", "auth", "history", "campaigns", "import-export", "assets", "asset-links", "media"],
  register: registerAudioModule,
};
