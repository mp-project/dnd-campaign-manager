import { z } from "zod";

import { booleanQueryDto, uuidDto } from "#core/http/dto";

export const RequestSessionsParamsSchema = z.strictObject({
  campaignId: uuidDto,
});

export const RequestSessionItemParamsSchema = RequestSessionsParamsSchema.extend({
  sessionId: uuidDto,
});

/**
 * The list holds every session the viewer reads, small enough for one answer; the frontend splits it
 * into planned and past ones. `archived` asks for the archived sessions instead (game master and
 * editors); `assetId` finds the session of an asset (a search hit names the asset).
 */
export const RequestSessionsQuerySchema = z.strictObject({
  archived: booleanQueryDto.optional(),
  assetId: uuidDto.optional(),
});

export type RequestSessionsQueryDto = z.infer<typeof RequestSessionsQuerySchema>;
