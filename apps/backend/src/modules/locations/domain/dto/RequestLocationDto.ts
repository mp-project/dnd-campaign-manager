import { z } from "zod";

import { booleanQueryDto, uuidDto } from "#core/http/dto";

export const RequestLocationsParamsSchema = z.strictObject({
  campaignId: uuidDto,
});

export const RequestLocationItemParamsSchema = RequestLocationsParamsSchema.extend({
  locationId: uuidDto,
});

/**
 * The list is the whole hierarchy the viewer reads, small enough for one answer. `archived` asks
 * for the archived places instead (GMs and editors); `assetId` finds the place of an asset (a
 * search hit names the asset).
 */
export const RequestLocationsQuerySchema = z.strictObject({
  archived: booleanQueryDto.optional(),
  assetId: uuidDto.optional(),
});

export type RequestLocationsQueryDto = z.infer<typeof RequestLocationsQuerySchema>;
