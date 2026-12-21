import { z } from "zod";

import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { SoundBaseSchema } from "#src/modules/audio/domain/dto/BaseSoundDto";

/**
 * Asset and sound in one action; the file follows through the media routes (role `TRACK`,
 * primary). Without `loop` ambience loops and effects play once.
 */
export const CreateSoundSchema = SoundBaseSchema.pick({ name: true, kind: true }).extend({
  summary: SoundBaseSchema.shape.summary.optional(),
  status: AssetEditableStatusSchema.default("ACTIVE"),
  volume: SoundBaseSchema.shape.volume.default(80),
  loop: SoundBaseSchema.shape.loop.optional(),
});

export type CreateSoundDto = z.infer<typeof CreateSoundSchema>;
