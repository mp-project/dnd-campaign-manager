import type { z } from "zod";

import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import {
  effectOutcomeIssues,
  sectionKindIssues,
  StorylineSectionBaseSchema,
} from "#src/modules/storylines/domain/dto/BaseStorylineSectionDto";

/** Asset and scene are created in one action, in the storyline of the path. */
export const CreateStorylineSectionSchema = StorylineSectionBaseSchema.pick({ name: true })
  .extend({
    summary: StorylineSectionBaseSchema.shape.summary.optional(),
    status: AssetEditableStatusSchema.default("ACTIVE"),
    actKey: StorylineSectionBaseSchema.shape.actKey.default(null),
    kind: StorylineSectionBaseSchema.shape.kind.default("SCENE"),
    endKind: StorylineSectionBaseSchema.shape.endKind.default(null),
    locationAssetId: StorylineSectionBaseSchema.shape.locationAssetId.optional(),
    description: StorylineSectionBaseSchema.shape.description.default(""),
    readAloud: StorylineSectionBaseSchema.shape.readAloud.default(""),
    gmNotes: StorylineSectionBaseSchema.shape.gmNotes.optional(),
    epilogue: StorylineSectionBaseSchema.shape.epilogue.default(null),
    outcomes: StorylineSectionBaseSchema.shape.outcomes.default([]),
    steps: StorylineSectionBaseSchema.shape.steps.default([]),
    effects: StorylineSectionBaseSchema.shape.effects.default([]),
    variants: StorylineSectionBaseSchema.shape.variants.default([]),
    entryCondition: StorylineSectionBaseSchema.shape.entryCondition.default(null),
    repeatable: StorylineSectionBaseSchema.shape.repeatable.default(false),
    nextStorylineAssetId: StorylineSectionBaseSchema.shape.nextStorylineAssetId.default(null),
    playlistAssetId: StorylineSectionBaseSchema.shape.playlistAssetId.default(null),
    ambienceAssetIds: StorylineSectionBaseSchema.shape.ambienceAssetIds.default([]),
  })
  .superRefine((value, context) => {
    for (const issue of sectionKindIssues(value)) {
      context.addIssue({ code: "custom", ...issue });
    }
    for (const { path, message } of effectOutcomeIssues(value)) {
      context.addIssue({ code: "custom", path, message });
    }
  });

export type CreateStorylineSectionDto = z.infer<typeof CreateStorylineSectionSchema>;
