import type { AppDatabase } from "#core/db/pool";
import { campaignHistoryAccess } from "#core/history/campaignHistoryAccess";
import { defineTrackedEntity, field } from "#core/history/defineTrackedEntity";
import type { CampaignRole } from "#core/http/requestContext";
import { ACTION_EVENTS } from "#core/log/catalog/index";
import { actionNames } from "#core/log/events/index";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/index";
import { PlaylistBaseSchema } from "#src/modules/audio/domain/dto/BasePlaylistDto";
import { SoundBaseSchema } from "#src/modules/audio/domain/dto/BaseSoundDto";
import { playlists, sounds } from "#src/modules/audio/domain/entities/AudioTables";
import type { PlaylistRow } from "#src/modules/audio/domain/repository/PlaylistsRepository";
import type { SoundRow } from "#src/modules/audio/domain/repository/SoundsRepository";

export const PLAYLIST_ENTITY_TYPE = "playlist";
export const SOUND_ENTITY_TYPE = "sound";

export const PLAYLIST_ACTIONS = actionNames(ACTION_EVENTS.playlist);
export const SOUND_ACTIONS = actionNames(ACTION_EVENTS.sound);

/** Actions GMs may undo in the history of the asset: changes that touch the asset. */
export const PLAYLIST_ASSET_ACTIONS: readonly string[] = [
  PLAYLIST_ACTIONS.update,
  PLAYLIST_ACTIONS.delete,
  PLAYLIST_ACTIONS.restore,
];
export const SOUND_ASSET_ACTIONS: readonly string[] = [SOUND_ACTIONS.update, SOUND_ACTIONS.delete, SOUND_ACTIONS.restore];

type TrackedAudioDeps = {
  resolveRole(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRole | null>;
  /** Refuses changes to content whose asset is archived. */
  assertChangeable(assetId: string, db: AppDatabase): Promise<void>;
};

/**
 * History rules of playlists: GMs and editors change them, so only they read the history. Name,
 * summary and status are fields of the asset; the tracks are media assignments of the asset.
 */
export function createTrackedPlaylist(deps: TrackedAudioDeps) {
  return defineTrackedEntity({
    type: PLAYLIST_ENTITY_TYPE,
    table: playlists,
    baseSchema: PlaylistBaseSchema,
    campaignId: (row) => row.campaignId,
    root: (row) => ({ type: ASSET_ENTITY_TYPE, id: row.assetId }),
    access: campaignHistoryAccess<PlaylistRow>({ campaignId: (row) => row.campaignId, resolveRole: deps.resolveRole }),
    fields: {
      mood: field.value(),
      campaignId: field.ignore(),
      assetId: field.ignore(),
    },
    guard: async (next, _current, db) => {
      await deps.assertChangeable(next.assetId, db);
    },
  });
}

/** History rules of sounds, like playlists. */
export function createTrackedSound(deps: TrackedAudioDeps) {
  return defineTrackedEntity({
    type: SOUND_ENTITY_TYPE,
    table: sounds,
    baseSchema: SoundBaseSchema,
    campaignId: (row) => row.campaignId,
    root: (row) => ({ type: ASSET_ENTITY_TYPE, id: row.assetId }),
    access: campaignHistoryAccess<SoundRow>({ campaignId: (row) => row.campaignId, resolveRole: deps.resolveRole }),
    fields: {
      kind: field.value(),
      volume: field.value(),
      loop: field.value(),
      campaignId: field.ignore(),
      assetId: field.ignore(),
    },
    guard: async (next, _current, db) => {
      await deps.assertChangeable(next.assetId, db);
    },
  });
}

export type TrackedPlaylist = ReturnType<typeof createTrackedPlaylist>;
export type TrackedSound = ReturnType<typeof createTrackedSound>;
