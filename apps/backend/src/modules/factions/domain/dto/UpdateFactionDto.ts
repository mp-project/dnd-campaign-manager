import { z } from "zod";

import { expectedVersionDto } from "#core/http/dto";
import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { FactionBaseSchema } from "#src/modules/factions/domain/dto/BaseFactionDto";

/** `expectedAssetVersion` is the version of the asset, which holds name, summary and status. */
const expectedAssetVersionDto = z.strictObject({
  expectedAssetVersion: z.coerce.number().int().positive(),
});

/**
 * Both versions come from the last response; only a change of the same field by somebody else is a
 * conflict (412). `secretRevealed` reveals the secret to the players (or hides it again).
 */
export const UpdateFactionSchema = FactionBaseSchema.pick({
  name: true,
  summary: true,
  type: true,
  state: true,
  seatLocationAssetId: true,
  approxMembers: true,
  epithet: true,
  emblem: true,
  motto: true,
  goals: true,
  description: true,
  gmNotes: true,
  secret: true,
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
export const FactionLifecycleCommandSchema = expectedAssetVersionDto;

export type UpdateFactionDto = z.infer<typeof UpdateFactionSchema>;
