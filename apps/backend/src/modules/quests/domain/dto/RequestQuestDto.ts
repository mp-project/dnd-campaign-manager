import { z } from "zod";

import { booleanQueryDto, uuidDto } from "#core/http/dto";

export const RequestQuestsParamsSchema = z.strictObject({
  campaignId: uuidDto,
});

export const RequestQuestItemParamsSchema = RequestQuestsParamsSchema.extend({
  questId: uuidDto,
});

/**
 * The list holds every quest the viewer reads, small enough for one answer; the frontend filters.
 * `archived` asks for the archived quests instead (GMs and editors); `assetId` finds the quest of an
 * asset (a search hit names the asset); `involvedAssetId` the quests a person or faction gives or takes
 * back or that play at a place (for players only when they read that content).
 */
export const RequestQuestsQuerySchema = z.strictObject({
  archived: booleanQueryDto.optional(),
  assetId: uuidDto.optional(),
  involvedAssetId: uuidDto.optional(),
});

export type RequestQuestsQueryDto = z.infer<typeof RequestQuestsQuerySchema>;
