import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { AssetBaseSchema } from "#src/modules/assets/index";
import { PLAYLIST_MOODS } from "#src/modules/audio/domain/entities/AudioTables";

/**
 * All playlist fields with their validation rules, including the asset fields a playlist shows as
 * its own (`name` is the title of the asset). Request and response DTOs derive via `pick`.
 */
export const PlaylistBaseSchema = z.strictObject({
  id: uuidDto,
  assetId: uuidDto,
  campaignId: uuidDto,
  name: AssetBaseSchema.shape.title,
  summary: AssetBaseSchema.shape.summary,
  status: AssetBaseSchema.shape.status,
  mood: z.enum(PLAYLIST_MOODS),
});
