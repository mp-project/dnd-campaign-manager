import { z } from "zod";

import { expectedVersionDto } from "#core/http/dto";
import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { SoundBaseSchema } from "#src/modules/audio/domain/dto/BaseSoundDto";
import { expectedAssetVersionDto } from "#src/modules/audio/domain/dto/UpdatePlaylistDto";

/** Both versions come from the last response; only a change of the same field by somebody else is a conflict (412). */
export const UpdateSoundSchema = SoundBaseSchema.pick({
  name: true,
  summary: true,
  kind: true,
  volume: true,
  loop: true,
})
  .extend({ status: AssetEditableStatusSchema })
  .partial()
  .extend(expectedVersionDto.shape)
  .extend(expectedAssetVersionDto.shape)
  .refine(
    (value) =>
      Object.entries(value).some(
        ([key, fieldValue]) => key !== "expectedVersion" && key !== "expectedAssetVersion" && fieldValue !== undefined,
      ),
    { message: "At least one field must be provided for patch updates" },
  );

export type UpdateSoundDto = z.infer<typeof UpdateSoundSchema>;
