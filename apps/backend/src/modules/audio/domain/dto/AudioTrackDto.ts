import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { type AssetMediaRow, MEDIA_STATUSES, type MediaFileRow } from "#src/modules/media/index";

/**
 * A track: an audio file on the playlist or sound (`TRACK` assignment). `title` and `artist` are the
 * assignment's own texts (title and caption), null when unset; players show `title ?? fileName`.
 * Changing, reordering and removing go through the media routes with `assignmentId` and `version`.
 * `status` is the file's; only `READY` plays.
 */
export const AudioTrackSchema = z.strictObject({
  assignmentId: uuidDto,
  version: z.number().int().positive(),
  mediaId: uuidDto,
  title: z.string().nullable(),
  artist: z.string().nullable(),
  fileName: z.string(),
  mimeType: z.string(),
  durationSeconds: z.number().int().min(0).nullable(),
  status: z.enum(MEDIA_STATUSES),
  displayOrder: z.number().int().min(0),
  isPrimary: z.boolean(),
});

export type AudioTrackDto = z.infer<typeof AudioTrackSchema>;

/** The tracks of an asset as loaded by `MediaService.listTracksOf`. */
export type TrackRow = { assignment: AssetMediaRow; file: MediaFileRow };

export function toAudioTrack({ assignment, file }: TrackRow): AudioTrackDto {
  return {
    assignmentId: assignment.id,
    version: assignment.version,
    mediaId: file.id,
    title: assignment.title ?? file.title,
    artist: assignment.caption,
    fileName: file.originalName,
    mimeType: file.mimeType,
    durationSeconds: file.durationSeconds,
    status: file.status,
    displayOrder: assignment.displayOrder,
    isPrimary: assignment.isPrimary,
  };
}
