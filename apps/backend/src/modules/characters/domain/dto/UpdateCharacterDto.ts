import { z } from "zod";

import { expectedVersionDto } from "#core/http/dto";
import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { CharacterBaseSchema } from "#src/modules/characters/domain/dto/BaseCharacterDto";

/** `expectedAssetVersion` is the version of the asset, which holds name, summary and status. */
const expectedAssetVersionDto = z.strictObject({
  expectedAssetVersion: z.coerce.number().int().positive(),
});

/**
 * Both versions come from the last response; only a change of the same field by somebody else is a
 * conflict (412). Species, background, classes, feats and overrides are sent whole.
 */
export const UpdateCharacterSchema = CharacterBaseSchema.pick({
  name: true,
  summary: true,
  playerId: true,
  abilityMethod: true,
  abilities: true,
  species: true,
  background: true,
  classes: true,
  feats: true,
  overrides: true,
  alignment: true,
  age: true,
  height: true,
  weight: true,
  appearance: true,
  personality: true,
  ideals: true,
  bonds: true,
  flaws: true,
  backstory: true,
  gmNotes: true,
})
  .extend({ status: AssetEditableStatusSchema })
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
export const CharacterLifecycleCommandSchema = expectedAssetVersionDto;

export type UpdateCharacterDto = z.infer<typeof UpdateCharacterSchema>;
