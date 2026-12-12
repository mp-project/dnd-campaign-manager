import { z } from "zod";

import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { PlaylistBaseSchema } from "#src/modules/audio/domain/dto/BasePlaylistDto";

/** Asset and playlist in one action; tracks and the cover follow through the media routes (role `TRACK`, `COVER`). */
export const CreatePlaylistSchema = PlaylistBaseSchema.pick({ name: true }).extend({
  summary: PlaylistBaseSchema.shape.summary.optional(),
  status: AssetEditableStatusSchema.default("ACTIVE"),
  mood: PlaylistBaseSchema.shape.mood.default("CALM"),
});

export type CreatePlaylistDto = z.infer<typeof CreatePlaylistSchema>;
