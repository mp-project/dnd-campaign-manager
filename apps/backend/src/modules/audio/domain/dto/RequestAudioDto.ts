import { z } from "zod";

import { booleanQueryDto, enumListQueryDto, uuidDto } from "#core/http/dto";
import { SOUND_KINDS } from "#src/modules/audio/domain/entities/AudioTables";

export const RequestAudioParamsSchema = z.strictObject({
  campaignId: uuidDto,
});

export const RequestPlaylistItemParamsSchema = RequestAudioParamsSchema.extend({
  playlistId: uuidDto,
});

export const RequestSoundItemParamsSchema = RequestAudioParamsSchema.extend({
  soundId: uuidDto,
});

/**
 * The list holds every playlist of the campaign in one answer; the frontend filters. `archived`
 * asks for the archived ones instead; `assetId` finds the playlist of an asset (a search hit).
 */
export const RequestPlaylistsQuerySchema = z.strictObject({
  archived: booleanQueryDto.optional(),
  assetId: uuidDto.optional(),
});

/** Like playlists; `kind` narrows to ambience or effects. */
export const RequestSoundsQuerySchema = RequestPlaylistsQuerySchema.extend({
  kind: enumListQueryDto(z.enum(SOUND_KINDS)).optional(),
});

export type RequestPlaylistsQueryDto = z.infer<typeof RequestPlaylistsQuerySchema>;
export type RequestSoundsQueryDto = z.infer<typeof RequestSoundsQuerySchema>;
