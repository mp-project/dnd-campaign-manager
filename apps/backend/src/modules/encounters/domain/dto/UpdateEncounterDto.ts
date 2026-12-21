import { z } from "zod";

import { expectedVersionDto } from "#core/http/dto";
import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { EncounterBaseSchema } from "#src/modules/encounters/domain/dto/BaseEncounterDto";
import { partyRefinement } from "#src/modules/encounters/domain/dto/CreateEncounterDto";

/** `expectedAssetVersion` is the version of the asset, which holds name, summary and status. */
const expectedAssetVersionDto = z.strictObject({
  expectedAssetVersion: z.coerce.number().int().positive(),
});

/**
 * Both versions come from the last response; only a change of the same field by somebody else is a
 * conflict (412). State and outcome change through their own route; the group is sent whole.
 */
export const UpdateEncounterSchema = EncounterBaseSchema.pick({
  name: true,
  summary: true,
  type: true,
  locationAssetId: true,
  opposingAlignment: true,
  triggerTiming: true,
  triggerText: true,
  playlistAssetId: true,
  soundAssetIds: true,
  description: true,
  gmNotes: true,
  difficultyOverride: true,
  partySize: true,
  partyLevel: true,
  phases: true,
  challenges: true,
  monsters: true,
  npcs: true,
  rewards: true,
  battlemap: true,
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
  )
  .refine((value) => (value.partySize === undefined) === (value.partyLevel === undefined), {
    message: "Send the group's size and level together",
    path: ["partyLevel"],
  })
  .refine(...partyRefinement);

/** Archiving and restoring change the asset, so both use the asset version. */
export const EncounterLifecycleCommandSchema = expectedAssetVersionDto;

/**
 * Moves the encounter to another state; `COMPLETED` needs the `outcome`, the other states take none.
 * A victory or defeat books the reputation named for it; leaving it takes the booking back.
 */
export const ChangeEncounterStateSchema = expectedVersionDto
  .extend({
    state: EncounterBaseSchema.shape.state,
    outcome: EncounterBaseSchema.shape.outcome.optional(),
  })
  .refine((value) => (value.state === "COMPLETED") === (value.outcome != null), {
    message: "A completed encounter has an outcome, the other states none",
    path: ["outcome"],
  });

export type UpdateEncounterDto = z.infer<typeof UpdateEncounterSchema>;
export type ChangeEncounterStateDto = z.infer<typeof ChangeEncounterStateSchema>;
