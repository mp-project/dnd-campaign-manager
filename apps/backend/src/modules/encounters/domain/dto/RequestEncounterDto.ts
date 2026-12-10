import { z } from "zod";

import { booleanQueryDto, uuidDto } from "#core/http/dto";

export const RequestEncountersParamsSchema = z.strictObject({
  campaignId: uuidDto,
});

export const RequestEncounterItemParamsSchema = RequestEncountersParamsSchema.extend({
  encounterId: uuidDto,
});

/**
 * The list holds every encounter the viewer reads, small enough for one answer; the frontend filters.
 * `archived` asks for the archived encounters instead (GMs and editors); `assetId` finds the
 * encounter of an asset (a search hit names the asset); `involvedAssetId` the encounters at a place
 * or with a person or monster (for players only when they read that content, and never by monster).
 */
export const RequestEncountersQuerySchema = z.strictObject({
  archived: booleanQueryDto.optional(),
  assetId: uuidDto.optional(),
  involvedAssetId: uuidDto.optional(),
});

export type RequestEncountersQueryDto = z.infer<typeof RequestEncountersQuerySchema>;
