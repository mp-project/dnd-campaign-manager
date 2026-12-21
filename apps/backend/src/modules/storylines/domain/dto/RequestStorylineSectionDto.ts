import { z } from "zod";

import { booleanQueryDto, uuidDto } from "#core/http/dto";
import { RequestStorylineItemParamsSchema } from "#src/modules/storylines/domain/dto/RequestStorylineDto";

export const RequestStorylineSectionsParamsSchema = RequestStorylineItemParamsSchema;

export const RequestStorylineSectionItemParamsSchema = RequestStorylineItemParamsSchema.extend({
  sectionId: uuidDto,
});

/**
 * Scenes of every storyline of the campaign, by storyline and name. `assetId` finds the scene of an
 * asset (a search hit names the asset); `involvedAssetId` the scenes at a place, or whose steps name
 * that place, person or encounter; `archived` the scenes archived on their own instead (those of an
 * archived storyline come with it).
 */
export const RequestStorylineSectionsQuerySchema = z.strictObject({
  archived: booleanQueryDto.optional(),
  assetId: uuidDto.optional(),
  involvedAssetId: uuidDto.optional(),
});

export type RequestStorylineSectionsQueryDto = z.infer<typeof RequestStorylineSectionsQuerySchema>;
