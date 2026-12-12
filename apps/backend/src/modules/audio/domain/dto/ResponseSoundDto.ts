import { z } from "zod";

import { baseEntityResponseDto } from "#core/http/dto";
import { AudioTrackSchema, toAudioTrack, type TrackRow } from "#src/modules/audio/domain/dto/AudioTrackDto";
import { SoundBaseSchema } from "#src/modules/audio/domain/dto/BaseSoundDto";
import type { SoundWithAsset } from "#src/modules/audio/domain/repository/SoundsRepository";

/** View for GMs, editors and administrators (players have none yet). */
export const ResponseSoundSchema = baseEntityResponseDto
  .extend(
    SoundBaseSchema.pick({
      assetId: true,
      campaignId: true,
      name: true,
      summary: true,
      status: true,
      kind: true,
      volume: true,
      loop: true,
    }).shape,
  )
  .extend({
    view: z.literal("FULL"),
    assetVersion: z.number().int().positive(),
    /** What plays: the primary `TRACK` assignment, else the first; null before a file is attached. */
    file: AudioTrackSchema.nullable(),
  });

export const ResponseUpdateSoundSchema = ResponseSoundSchema.extend({
  merged: z.array(z.string()),
});

export const ResponseSoundListSchema = z.strictObject({
  data: z.array(
    ResponseSoundSchema.pick({
      view: true,
      id: true,
      version: true,
      updatedAt: true,
      assetId: true,
      assetVersion: true,
      name: true,
      summary: true,
      status: true,
      kind: true,
      volume: true,
      loop: true,
      file: true,
    }),
  ),
});

export type ResponseSoundDto = z.infer<typeof ResponseSoundSchema>;
export type ResponseSoundListDto = z.infer<typeof ResponseSoundListSchema>;

/** The file that plays: the primary track, else the first by order. */
function fileOf(rows: readonly TrackRow[]): TrackRow | undefined {
  return rows.find(({ assignment }) => assignment.isPrimary) ?? rows[0];
}

export function toSoundResponse({ sound, asset }: SoundWithAsset, rows: readonly TrackRow[]): ResponseSoundDto {
  const file = fileOf(rows);

  return {
    view: "FULL",
    id: sound.id,
    version: sound.version,
    createdAt: sound.createdAt.toISOString(),
    updatedAt: sound.updatedAt.toISOString(),
    deletedAt: sound.deletedAt?.toISOString() ?? null,
    createdBy: sound.createdBy,
    updatedBy: sound.updatedBy,
    assetId: sound.assetId,
    assetVersion: asset.version,
    campaignId: sound.campaignId,
    name: asset.title,
    summary: asset.summary,
    status: asset.status,
    kind: sound.kind,
    volume: sound.volume,
    loop: sound.loop,
    file: file ? toAudioTrack(file) : null,
  };
}

export function toSoundListItem(found: SoundWithAsset, rows: readonly TrackRow[]): ResponseSoundListDto["data"][number] {
  const full = toSoundResponse(found, rows);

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
    kind: full.kind,
    volume: full.volume,
    loop: full.loop,
    file: full.file,
  };
}
