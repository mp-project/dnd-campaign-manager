import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import {
  STORYLINE_POSITION_VIEWS,
  STORYLINE_POSITIONS_MAX,
} from "#src/modules/storylines/domain/entities/StorylinesTable";

/** Where a scene lies on a canvas, in the canvas' world coordinates. */
export const StorylinePositionSchema = z.strictObject({
  sectionId: uuidDto,
  x: z.number(),
  y: z.number(),
});

/**
 * Scenes of the storyline moved on one canvas, stored at once. Layout only: no versions, the last
 * write wins; scenes left out keep their place.
 */
export const SaveStorylinePositionsSchema = z.strictObject({
  view: z.enum(STORYLINE_POSITION_VIEWS),
  positions: z
    .array(StorylinePositionSchema)
    .min(1)
    .max(STORYLINE_POSITIONS_MAX)
    .refine((items) => new Set(items.map((item) => item.sectionId)).size === items.length, {
      message: "One entry per scene",
    }),
});

export type SaveStorylinePositionsDto = z.infer<typeof SaveStorylinePositionsSchema>;
