import type { z } from "zod";

import { expectedVersionDto } from "#core/http/dto";
import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { StorylineSectionBaseSchema } from "#src/modules/storylines/domain/dto/BaseStorylineSectionDto";
import { changesSomething, expectedAssetVersionDto } from "#src/modules/storylines/domain/dto/UpdateStorylineDto";

/**
 * Both versions come from the last response; only a change of the same field by somebody else is a
 * conflict (412). Kind, end kind, epilogue and outcomes must fit together after the change (an end
 * has how it turns out and no outcomes); an outcome a connection starts from, a condition or an
 * effect names can't go (409). Effects and variants are sent whole; entry condition and repeatable
 * belong to side scenes, the next storyline to ends, so a kind change clears them in the same request.
 */
export const UpdateStorylineSectionSchema = StorylineSectionBaseSchema.pick({
  name: true,
  summary: true,
  actKey: true,
  kind: true,
  endKind: true,
  locationAssetId: true,
  description: true,
  readAloud: true,
  gmNotes: true,
  epilogue: true,
  outcomes: true,
  steps: true,
  effects: true,
  variants: true,
  entryCondition: true,
  repeatable: true,
  nextStorylineAssetId: true,
  playlistAssetId: true,
  ambienceAssetIds: true,
})
  .extend({ status: AssetEditableStatusSchema })
  .partial()
  .extend(expectedVersionDto.shape)
  .extend(expectedAssetVersionDto.shape)
  .refine(...changesSomething);

export type UpdateStorylineSectionDto = z.infer<typeof UpdateStorylineSectionSchema>;
