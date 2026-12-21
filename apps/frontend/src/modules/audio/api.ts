import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

/** A playlist of the campaign with its tracks in order (game master and editors only). */
export type Playlist = ApiData<"listPlaylists">["data"][number];
/** A sound of the campaign: ambience (runs in the background) or an effect (played once). */
export type Sound = ApiData<"listSounds">["data"][number];
export type PlaylistMood = Playlist["mood"];
export type SoundKind = Sound["kind"];
/** One playlist as its editor loads it. */
export type FullPlaylist = ApiData<"getPlaylist">;
/** One sound as its editor loads it. */
export type FullSound = ApiData<"getSound">;
/** A track: an audio file attached to a playlist or sound. */
export type AudioTrack = FullPlaylist["tracks"][number];
/** A file of the campaign's audio library. */
export type LibraryFile = Extract<ApiData<"listMedia">["data"][number], { view: "FULL" }>;

type Body<K extends keyof operations> = operations[K] extends { requestBody?: { content: { "application/json": infer B } } } ? B : never;
export type CreatePlaylistBody = Body<"createPlaylist">;
export type UpdatePlaylistBody = Body<"updatePlaylist">;
export type CreateSoundBody = Body<"createSound">;
export type UpdateSoundBody = Body<"updateSound">;

/** Every active playlist of the campaign by name, with its tracks; `archived` the archived ones instead. */
export async function listPlaylists(campaignId: string, archived = false): Promise<Playlist[]> {
  return (
    await unwrap(api.GET("/api/v1/campaigns/{campaignId}/playlists", { params: { path: { campaignId }, query: archived ? { archived } : {} } }))
  ).data;
}

/** Every active sound of the campaign by name, with the file it plays; `archived` the archived ones instead. */
export async function listSounds(campaignId: string, archived = false): Promise<Sound[]> {
  return (
    await unwrap(api.GET("/api/v1/campaigns/{campaignId}/sounds", { params: { path: { campaignId }, query: archived ? { archived } : {} } }))
  ).data;
}

export function getPlaylist(campaignId: string, playlistId: string, client = api) {
  return unwrap(client.GET("/api/v1/campaigns/{campaignId}/playlists/{playlistId}", { params: { path: { campaignId, playlistId } } }));
}

export function createPlaylist(campaignId: string, body: CreatePlaylistBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/playlists", { params: { path: { campaignId } }, body }));
}

export function updatePlaylist(campaignId: string, playlistId: string, body: UpdatePlaylistBody) {
  return unwrap(api.PATCH("/api/v1/campaigns/{campaignId}/playlists/{playlistId}", { params: { path: { campaignId, playlistId } }, body }));
}

export function archivePlaylist(campaignId: string, playlistId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/playlists/{playlistId}", {
      params: { path: { campaignId, playlistId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restorePlaylist(campaignId: string, playlistId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/playlists/{playlistId}/restore", {
      params: { path: { campaignId, playlistId } },
      body: { expectedAssetVersion },
    }),
  );
}

export function getSound(campaignId: string, soundId: string, client = api) {
  return unwrap(client.GET("/api/v1/campaigns/{campaignId}/sounds/{soundId}", { params: { path: { campaignId, soundId } } }));
}

export function createSound(campaignId: string, body: CreateSoundBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/sounds", { params: { path: { campaignId } }, body }));
}

export function updateSound(campaignId: string, soundId: string, body: UpdateSoundBody) {
  return unwrap(api.PATCH("/api/v1/campaigns/{campaignId}/sounds/{soundId}", { params: { path: { campaignId, soundId } }, body }));
}

export function archiveSound(campaignId: string, soundId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/sounds/{soundId}", { params: { path: { campaignId, soundId }, query: { expectedAssetVersion } } }),
  );
}

export function restoreSound(campaignId: string, soundId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/sounds/{soundId}/restore", { params: { path: { campaignId, soundId } }, body: { expectedAssetVersion } }),
  );
}

/** The most library files read: ten pages of the largest size the API hands out. */
const LIBRARY_PAGES_MAX = 10;

/** The campaign's audio files (the library), newest first as the API lists them. */
export async function listAudioLibrary(campaignId: string): Promise<LibraryFile[]> {
  const files: LibraryFile[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < LIBRARY_PAGES_MAX; page += 1) {
    const answer = await unwrap(
      api.GET("/api/v1/campaigns/{campaignId}/media", {
        params: { path: { campaignId }, query: { kind: "audio", limit: 100, ...(cursor ? { cursor } : {}) } },
      }),
    );
    for (const file of answer.data) if (file.view === "FULL") files.push(file);
    if (!answer.pageInfo.nextCursor) break;
    cursor = answer.pageInfo.nextCursor;
  }
  return files;
}

/** Where a playlist or sound is used: `typedUsages` name the scenes, places, encounters and storylines. */
export type MusicUsages = ApiData<"getPlaylistUsages">;

export function getMusicUsages(campaignId: string, kind: "playlist" | "sound", id: string): Promise<MusicUsages> {
  return kind === "playlist"
    ? unwrap(api.GET("/api/v1/campaigns/{campaignId}/playlists/{playlistId}/usages", { params: { path: { campaignId, playlistId: id } } }))
    : unwrap(api.GET("/api/v1/campaigns/{campaignId}/sounds/{soundId}/usages", { params: { path: { campaignId, soundId: id } } }));
}
