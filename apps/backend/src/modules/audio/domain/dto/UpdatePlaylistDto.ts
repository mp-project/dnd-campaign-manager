import { z } from "zod";

import { expectedVersionDto } from "#core/http/dto";
import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { PlaylistBaseSchema } from "#src/modules/audio/domain/dto/BasePlaylistDto";

/** `expectedAssetVersion` is the version of the asset, which holds name, summary and status. */
export const expectedAssetVersionDto = z.strictObject({
  expectedAssetVersion: z.coerce.number().int().positive(),
});

/** Both versions come from the last response; only a change of the same field by somebody else is a conflict (412). */
export const UpdatePlaylistSchema = PlaylistBaseSchema.pick({ name: true, summary: true, mood: true })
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

/** Archiving and restoring change the asset, so both use the asset version. */
export const AudioLifecycleCommandSchema = expectedAssetVersionDto;

export type UpdatePlaylistDto = z.infer<typeof UpdatePlaylistSchema>;
