import { z } from "zod";

import { expectedVersionDto } from "#core/http/dto";
import { StatBlockChangeSchema } from "#src/modules/actors/index";
import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { MonsterBaseSchema } from "#src/modules/monsters/domain/dto/BaseMonsterDto";

/** `expectedAssetVersion` is the version of the asset, which holds name, summary and status. */
const expectedAssetVersionDto = z.strictObject({
  expectedAssetVersion: z.coerce.number().int().positive(),
});

/**
 * The versions come from the last response; only a change of the same field by somebody else is a
 * conflict (412).
 */
export const UpdateMonsterSchema = MonsterBaseSchema.pick({
  name: true,
  summary: true,
  challengeRating: true,
  experiencePoints: true,
  habitats: true,
  epithet: true,
  description: true,
  gmNotes: true,
  loot: true,
  knowledge: true,
  revealedSections: true,
})
  // The parts of the stat block that change, with its version (`statBlock.version` of the last response).
  .extend({ status: AssetEditableStatusSchema, statBlock: StatBlockChangeSchema })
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
export const MonsterLifecycleCommandSchema = expectedAssetVersionDto;

export type UpdateMonsterDto = z.infer<typeof UpdateMonsterSchema>;
