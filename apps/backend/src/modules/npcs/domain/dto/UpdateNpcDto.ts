import { z } from "zod";

import { expectedVersionDto } from "#core/http/dto";
import { StatBlockChangeSchema } from "#src/modules/actors/index";
import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { NpcBaseSchema } from "#src/modules/npcs/domain/dto/BaseNpcDto";
import { SPECIES_ISSUE, speciesFits } from "#src/modules/npcs/domain/dto/CreateNpcDto";

/** `expectedAssetVersion` is the version of the asset, which holds name, summary and status. */
const expectedAssetVersionDto = z.strictObject({
  expectedAssetVersion: z.coerce.number().int().positive(),
});

/**
 * The person's stat block: the parts that change with its version (`statBlock.version`), a new one
 * with `expectedVersion: null` (the person had none; parts not sent take the defaults of a new stat
 * block), or null to remove it. A version that doesn't match what the person has (somebody added or
 * removed it meanwhile) is a conflict (412).
 */
const NpcStatBlockChangeSchema = StatBlockChangeSchema.extend({
  expectedVersion: StatBlockChangeSchema.shape.expectedVersion.nullable(),
}).nullable();

/**
 * Both versions come from the last response; only a change of the same field by somebody else is a
 * conflict (412). `secretRevealed` reveals the secret to the players (or hides it again). Setting
 * one of species and species text clears the other.
 */
export const UpdateNpcSchema = NpcBaseSchema.pick({
  name: true,
  summary: true,
  role: true,
  roleLabel: true,
  attitude: true,
  lifeStatus: true,
  speciesAssetId: true,
  speciesText: true,
  locationAssetId: true,
  epithet: true,
  appearance: true,
  voice: true,
  description: true,
  gmNotes: true,
  secret: true,
  level: true,
})
  .extend({ status: AssetEditableStatusSchema, secretRevealed: z.boolean(), statBlock: NpcStatBlockChangeSchema })
  .partial()
  .extend(expectedVersionDto.shape)
  .extend(expectedAssetVersionDto.shape)
  .refine(speciesFits, SPECIES_ISSUE)
  .refine(
    (value) =>
      Object.entries(value).some(
        ([key, fieldValue]) =>
          key !== "expectedVersion" && key !== "expectedAssetVersion" && fieldValue !== undefined,
      ),
    { message: "At least one field must be provided for patch updates" },
  );

/** Archiving and restoring change the asset, so both use the asset version. */
export const NpcLifecycleCommandSchema = expectedAssetVersionDto;

export type UpdateNpcDto = z.infer<typeof UpdateNpcSchema>;
