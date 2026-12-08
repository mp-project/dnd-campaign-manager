import { z } from "zod";

import { booleanQueryDto, uuidDto } from "#core/http/dto";

export const RequestNpcsParamsSchema = z.strictObject({
  campaignId: uuidDto,
});

export const RequestNpcItemParamsSchema = RequestNpcsParamsSchema.extend({
  npcId: uuidDto,
});

/**
 * The list holds every person the viewer reads, small enough for one answer; the frontend filters.
 * `archived` asks for the archived persons instead (GMs and editors); `assetId` finds the person of
 * an asset (a search hit names the asset); `locationAssetId` the persons staying at a place.
 */
export const RequestNpcsQuerySchema = z.strictObject({
  archived: booleanQueryDto.optional(),
  assetId: uuidDto.optional(),
  locationAssetId: uuidDto.optional(),
});

export type RequestNpcsQueryDto = z.infer<typeof RequestNpcsQuerySchema>;
