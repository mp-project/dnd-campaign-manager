import type { z } from "zod";

import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { StorylineBaseSchema } from "#src/modules/storylines/domain/dto/BaseStorylineDto";

/** Asset and storyline are created in one action; scenes and their connections follow. */
export const CreateStorylineSchema = StorylineBaseSchema.pick({ name: true }).extend({
  summary: StorylineBaseSchema.shape.summary.optional(),
  status: AssetEditableStatusSchema.default("ACTIVE"),
  structure: StorylineBaseSchema.shape.structure.default("BRANCHING"),
  state: StorylineBaseSchema.shape.state.default("PLANNED"),
  description: StorylineBaseSchema.shape.description.default(""),
  gmNotes: StorylineBaseSchema.shape.gmNotes.optional(),
  acts: StorylineBaseSchema.shape.acts.default([]),
  routes: StorylineBaseSchema.shape.routes.default([]),
  playlistAssetId: StorylineBaseSchema.shape.playlistAssetId.default(null),
});

export type CreateStorylineDto = z.infer<typeof CreateStorylineSchema>;
