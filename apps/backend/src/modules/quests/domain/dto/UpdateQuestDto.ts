import { z } from "zod";

import { expectedVersionDto } from "#core/http/dto";
import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { QuestBaseSchema } from "#src/modules/quests/domain/dto/BaseQuestDto";

/** `expectedAssetVersion` is the version of the asset, which holds name, summary and status. */
const expectedAssetVersionDto = z.strictObject({
  expectedAssetVersion: z.coerce.number().int().positive(),
});

/**
 * Both versions come from the last response; only a change of the same field by somebody else is a
 * conflict (412). State and run change through their own routes.
 */
export const UpdateQuestSchema = QuestBaseSchema.pick({
  name: true,
  summary: true,
  type: true,
  giverAssetId: true,
  handInAssetId: true,
  locationAssetId: true,
  description: true,
  gmNotes: true,
  goals: true,
  prerequisites: true,
  items: true,
  rewards: true,
  repeatable: true,
  maxRuns: true,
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
export const QuestLifecycleCommandSchema = expectedAssetVersionDto;

/**
 * Moves the quest to another state. Reaching an outcome books the reputation changes named for it
 * (once per run); leaving an outcome takes them back.
 */
export const ChangeQuestStateSchema = expectedVersionDto.extend({
  state: QuestBaseSchema.shape.state,
});

/** Offers a finished repeatable quest again: the next run, offered, every goal open. */
export const RerunQuestSchema = expectedVersionDto;

export type UpdateQuestDto = z.infer<typeof UpdateQuestSchema>;
export type ChangeQuestStateDto = z.infer<typeof ChangeQuestStateSchema>;
