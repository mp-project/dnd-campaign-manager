import { z } from "zod";

import { expectedVersionDto } from "#core/http/dto";
import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { StorylineBaseSchema } from "#src/modules/storylines/domain/dto/BaseStorylineDto";

/** `expectedAssetVersion` is the version of the asset, which holds name, summary and status. */
export const expectedAssetVersionDto = z.strictObject({
  expectedAssetVersion: z.coerce.number().int().positive(),
});

/** At least one field besides the versions. */
export const changesSomething = [
  (value: Record<string, unknown>) =>
    Object.entries(value).some(
      ([key, fieldValue]) => key !== "expectedVersion" && key !== "expectedAssetVersion" && fieldValue !== undefined,
    ),
  { message: "At least one field must be provided for patch updates" },
] as const;

/**
 * Both versions come from the last response; only a change of the same field by somebody else is a
 * conflict (412). Acts, routes and connections are sent whole; a connection names scenes and a route of
 * this storyline.
 */
export const UpdateStorylineSchema = StorylineBaseSchema.pick({
  name: true,
  summary: true,
  structure: true,
  state: true,
  description: true,
  gmNotes: true,
  acts: true,
  routes: true,
  connections: true,
  playlistAssetId: true,
})
  .extend({ status: AssetEditableStatusSchema })
  .partial()
  .extend(expectedVersionDto.shape)
  .extend(expectedAssetVersionDto.shape)
  .refine(...changesSomething);

/** Archiving and restoring change the asset, so both use the asset version. */
export const StorylineLifecycleCommandSchema = expectedAssetVersionDto;

export type UpdateStorylineDto = z.infer<typeof UpdateStorylineSchema>;
export type StorylineLifecycleCommandDto = z.infer<typeof StorylineLifecycleCommandSchema>;
