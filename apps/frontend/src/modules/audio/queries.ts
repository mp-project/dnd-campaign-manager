import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getMusicUsages, getPlaylist, getSound, listAudioLibrary, listPlaylists, listSounds } from "./api";

/** The campaign's playlists with their tracks (`archived` the archived ones). */
export function playlistsQuery(campaignId: string, archived = false) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "audio", "playlists", { archived }),
    queryFn: () => listPlaylists(campaignId, archived),
    ...cachePolicy("list"),
  });
}

/** The campaign's sounds with their files (`archived` the archived ones). */
export function soundsQuery(campaignId: string, archived = false) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "audio", "sounds", { archived }),
    queryFn: () => listSounds(campaignId, archived),
    ...cachePolicy("list"),
  });
}

/** One playlist for its editor. */
export function playlistQuery(campaignId: string, playlistId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "audio", "playlist", playlistId),
    queryFn: () => getPlaylist(campaignId, playlistId),
    ...cachePolicy("content"),
  });
}

/** One sound for its editor. */
export function soundQuery(campaignId: string, soundId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "audio", "sound", soundId),
    queryFn: () => getSound(campaignId, soundId),
    ...cachePolicy("content"),
  });
}

/** The campaign's audio files, to attach one that is already uploaded. */
export function audioLibraryQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "audio", "library"),
    queryFn: () => listAudioLibrary(campaignId),
    ...cachePolicy("list"),
  });
}

/** Where a playlist or sound is used. */
export function musicUsagesQuery(campaignId: string, kind: "playlist" | "sound", id: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "audio", "usages", kind, id),
    queryFn: () => getMusicUsages(campaignId, kind, id),
    ...cachePolicy("content"),
  });
}
