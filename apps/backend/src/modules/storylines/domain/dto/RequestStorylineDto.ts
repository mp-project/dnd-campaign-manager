import { z } from "zod";

import { booleanQueryDto, uuidDto } from "#core/http/dto";

export const RequestStorylinesParamsSchema = z.strictObject({
  campaignId: uuidDto,
});

export const RequestStorylineItemParamsSchema = RequestStorylinesParamsSchema.extend({
  storylineId: uuidDto,
});

/**
 * Every storyline of the campaign with its scenes, small enough for one answer; the frontend builds
 * the tree. `archived` asks for the archived storylines instead; `assetId` finds the storyline of an
 * asset (a search hit names the asset).
 */
export const RequestStorylinesQuerySchema = z.strictObject({
  archived: booleanQueryDto.optional(),
  assetId: uuidDto.optional(),
});

export type RequestStorylinesQueryDto = z.infer<typeof RequestStorylinesQuerySchema>;
