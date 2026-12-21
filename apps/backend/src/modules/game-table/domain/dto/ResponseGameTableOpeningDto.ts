import { z } from "zod";

import { ResponseCampaignFlagListSchema } from "#src/modules/campaign-state/index";
import { ResponseGameTableSchema } from "#src/modules/game-table/domain/dto/ResponseGameTableDto";
import { ResponseSessionSchema } from "#src/modules/sessions/index";
import { ResponseStorylineSchema, ResponseStorylineSectionSchema } from "#src/modules/storylines/index";

/** The table with what its first page shows, each part as its own route answers it. */
export const ResponseGameTableOpeningSchema = z.strictObject({
  table: ResponseGameTableSchema,
  /** The running session; null without one. */
  session: ResponseSessionSchema.nullable(),
  /** The current scene and its storyline; null without one. */
  section: ResponseStorylineSectionSchema.nullable(),
  storyline: ResponseStorylineSchema.nullable(),
  flags: ResponseCampaignFlagListSchema.shape.data,
});

export type ResponseGameTableOpeningDto = z.infer<typeof ResponseGameTableOpeningSchema>;
