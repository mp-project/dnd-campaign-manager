import { z } from "zod";

import { baseEntityResponseDto } from "#core/http/dto";
import { type AudioTrackDto, AudioTrackSchema, toAudioTrack, type TrackRow } from "#src/modules/audio/domain/dto/AudioTrackDto";
import { PlaylistBaseSchema } from "#src/modules/audio/domain/dto/BasePlaylistDto";
import type { PlaylistWithAsset } from "#src/modules/audio/domain/repository/PlaylistsRepository";

/**
 * View for GMs, editors and administrators (players have none yet). `version` and the audit fields
 * belong to the playlist, `assetVersion` to its asset; changes send both back.
 */
export const ResponsePlaylistSchema = baseEntityResponseDto
  .extend(
    PlaylistBaseSchema.pick({ assetId: true, campaignId: true, name: true, summary: true, status: true, mood: true })
      .shape,
  )
  .extend({
    view: z.literal("FULL"),
    assetVersion: z.number().int().positive(),
    /** In playing order. */
    tracks: z.array(AudioTrackSchema),
    /** Sum of the tracks' known playing times. */
    totalSeconds: z.number().int().min(0),
  });

export const ResponseUpdatePlaylistSchema = ResponsePlaylistSchema.extend({
  merged: z.array(z.string()),
});

/** Every playlist in one answer, with its tracks, so the player can start one from the list. */
export const ResponsePlaylistListSchema = z.strictObject({
  data: z.array(
    ResponsePlaylistSchema.pick({
      view: true,
      id: true,
      version: true,
      updatedAt: true,
      assetId: true,
      assetVersion: true,
      name: true,
      summary: true,
      status: true,
      mood: true,
      tracks: true,
      totalSeconds: true,
    }),
  ),
});

export type ResponsePlaylistDto = z.infer<typeof ResponsePlaylistSchema>;
export type ResponsePlaylistListDto = z.infer<typeof ResponsePlaylistListSchema>;

function totalSecondsOf(tracks: readonly AudioTrackDto[]): number {
  return tracks.reduce((sum, track) => sum + (track.durationSeconds ?? 0), 0);
}

export function toPlaylistResponse({ playlist, asset }: PlaylistWithAsset, rows: readonly TrackRow[]): ResponsePlaylistDto {
  const tracks = rows.map(toAudioTrack);

  return {
    view: "FULL",
    id: playlist.id,
    version: playlist.version,
    createdAt: playlist.createdAt.toISOString(),
    updatedAt: playlist.updatedAt.toISOString(),
    deletedAt: playlist.deletedAt?.toISOString() ?? null,
    createdBy: playlist.createdBy,
    updatedBy: playlist.updatedBy,
    assetId: playlist.assetId,
    assetVersion: asset.version,
    campaignId: playlist.campaignId,
    name: asset.title,
    summary: asset.summary,
    status: asset.status,
    mood: playlist.mood,
    tracks,
    totalSeconds: totalSecondsOf(tracks),
  };
}

export function toPlaylistListItem(
  found: PlaylistWithAsset,
  rows: readonly TrackRow[],
): ResponsePlaylistListDto["data"][number] {
  const full = toPlaylistResponse(found, rows);

  return {
    view: full.view,
    id: full.id,
    version: full.version,
    updatedAt: full.updatedAt,
    assetId: full.assetId,
    assetVersion: full.assetVersion,
    name: full.name,
    summary: full.summary,
    status: full.status,
    mood: full.mood,
    tracks: full.tracks,
    totalSeconds: full.totalSeconds,
  };
}
