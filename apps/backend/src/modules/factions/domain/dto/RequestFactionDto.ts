import { z } from "zod";

import { booleanQueryDto, uuidDto } from "#core/http/dto";

export const RequestFactionsParamsSchema = z.strictObject({
  campaignId: uuidDto,
});

export const RequestFactionItemParamsSchema = RequestFactionsParamsSchema.extend({
  factionId: uuidDto,
});

/**
 * The list holds every faction the viewer reads, small enough for one answer; the frontend filters.
 * `archived` asks for the archived factions instead (GMs and editors); `assetId` finds the faction
 * of an asset (a search hit names the asset); `memberAssetId` the factions a person belongs to,
 * each with that person's `membership`.
 */
export const RequestFactionsQuerySchema = z.strictObject({
  archived: booleanQueryDto.optional(),
  assetId: uuidDto.optional(),
  memberAssetId: uuidDto.optional(),
});

export type RequestFactionsQueryDto = z.infer<typeof RequestFactionsQuerySchema>;
