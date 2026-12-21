import {
  assetFieldsOf,
  contentImportType,
  type ImportExportModuleDependencies,
} from "#src/modules/import-export/index";
import { CreatePlaylistSchema } from "#src/modules/audio/domain/dto/CreatePlaylistDto";
import { CreateSoundSchema } from "#src/modules/audio/domain/dto/CreateSoundDto";
import type { PlaylistsRepository } from "#src/modules/audio/domain/repository/PlaylistsRepository";
import type { SoundsRepository } from "#src/modules/audio/domain/repository/SoundsRepository";
import type { CreatePlaylistUseCase } from "#src/modules/audio/useCase/CreatePlaylistUseCase";
import type { CreateSoundUseCase } from "#src/modules/audio/useCase/CreateSoundUseCase";
import type { UpdatePlaylistUseCase } from "#src/modules/audio/useCase/UpdatePlaylistUseCase";
import type { UpdateSoundUseCase } from "#src/modules/audio/useCase/UpdateSoundUseCase";

/**
 * Playlists and sounds of `playlists.json` and `sounds.json`, only as part of a whole campaign:
 * their files are the media assignments of role `TRACK`, attached like every picture.
 */
export function registerAudioImport(
  importExport: ImportExportModuleDependencies,
  repositories: { playlists: PlaylistsRepository; sounds: SoundsRepository },
  useCases: {
    createPlaylist: CreatePlaylistUseCase;
    updatePlaylist: UpdatePlaylistUseCase;
    createSound: CreateSoundUseCase;
    updateSound: UpdateSoundUseCase;
  },
): void {
  importExport.imports.registerType({
    ...contentImportType({
      module: "audio",
      file: "playlists",
      assetType: "PLAYLIST",
      schema: CreatePlaylistSchema,
      toCommand: (record) => ({ ...assetFieldsOf(record), mood: record.mood ?? undefined }),
      example: { asset: { title: "Taverne am Abend", status: "ACTIVE" }, tags: [], mood: "FESTIVE", media: [] },
      create: useCases.createPlaylist,
      find: async (db, assetId) => (await repositories.playlists.findByAssetIds(db, [assetId])).get(assetId),
      update: (writer, found, fields) =>
        useCases.updatePlaylist.execute(writer.context, {
          campaignId: writer.campaignId,
          playlistId: found.playlist.id,
          command: { ...fields, expectedVersion: found.playlist.version, expectedAssetVersion: found.asset.version },
        }),
      rowIdsOf: (db, assetIds) => repositories.playlists.findIdsByAssetIds(db, assetIds),
    }),
    campaignOnly: true,
  });

  importExport.imports.registerType({
    ...contentImportType({
      module: "audio",
      file: "sounds",
      assetType: "SOUND",
      schema: CreateSoundSchema,
      toCommand: (record) => ({
        ...assetFieldsOf(record),
        kind: record.kind,
        volume: record.volume ?? undefined,
        loop: record.loop ?? undefined,
      }),
      example: { asset: { title: "Regen am Fenster", status: "ACTIVE" }, tags: [], kind: "AMBIENCE", volume: 60, loop: true, media: [] },
      create: useCases.createSound,
      find: async (db, assetId) => (await repositories.sounds.findByAssetIds(db, [assetId])).get(assetId),
      update: (writer, found, fields) =>
        useCases.updateSound.execute(writer.context, {
          campaignId: writer.campaignId,
          soundId: found.sound.id,
          command: { ...fields, expectedVersion: found.sound.version, expectedAssetVersion: found.asset.version },
        }),
      rowIdsOf: (db, assetIds) => repositories.sounds.findIdsByAssetIds(db, assetIds),
    }),
    campaignOnly: true,
  });
}
