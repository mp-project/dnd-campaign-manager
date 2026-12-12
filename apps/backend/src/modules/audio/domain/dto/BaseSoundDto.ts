import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { AssetBaseSchema } from "#src/modules/assets/index";
import { SOUND_KINDS, SOUND_VOLUME_MAX } from "#src/modules/audio/domain/entities/AudioTables";

/** All sound fields with their validation rules, including the asset fields it shows as its own. */
export const SoundBaseSchema = z.strictObject({
  id: uuidDto,
  assetId: uuidDto,
  campaignId: uuidDto,
  name: AssetBaseSchema.shape.title,
  summary: AssetBaseSchema.shape.summary,
  status: AssetBaseSchema.shape.status,
  kind: z.enum(SOUND_KINDS),
  /** Percent; the listener's own volumes are mixed in on their device. */
  volume: z.number().int().min(0).max(SOUND_VOLUME_MAX),
  loop: z.boolean(),
});
