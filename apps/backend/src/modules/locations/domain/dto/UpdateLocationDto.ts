import { z } from "zod";

import { expectedVersionDto } from "#core/http/dto";
import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { LocationBaseSchema } from "#src/modules/locations/domain/dto/BaseLocationDto";

/** `expectedAssetVersion` is the version of the asset, which holds name, summary and status. */
const expectedAssetVersionDto = z.strictObject({
  expectedAssetVersion: z.coerce.number().int().positive(),
});

/**
 * Both versions come from the last response; only a change of the same field by somebody else is a
 * conflict (412). Moving a place is a change of `parentId`. `secretRevealed` reveals the secret to
 * the players (or hides it again).
 */
export const UpdateLocationSchema = LocationBaseSchema.pick({
  name: true,
  summary: true,
  parentId: true,
  type: true,
  accessibility: true,
  accessCondition: true,
  epithet: true,
  condition: true,
  description: true,
  gmNotes: true,
  secret: true,
  connections: true,
  ambienceAssetIds: true,
})
  .extend({ status: AssetEditableStatusSchema, secretRevealed: z.boolean() })
  .partial()
  .extend(expectedVersionDto.shape)
  .extend(expectedAssetVersionDto.shape)
  .refine(
    (value) =>
      Object.entries(value).some(
        ([key, fieldValue]) =>
          key !== "expectedVersion" && key !== "expectedAssetVersion" && fieldValue !== undefined,
      ),
    { message: "At least one field must be provided for patch updates" },
  );

/** Archiving and restoring change the asset, so both use the asset version. */
export const LocationLifecycleCommandSchema = expectedAssetVersionDto;

export type UpdateLocationDto = z.infer<typeof UpdateLocationSchema>;
