import { z } from "zod";

import { contentLanguageQueryDto } from "#core/content/language";
import { booleanQueryDto, uuidDto } from "#core/http/dto";

export const RequestMonstersParamsSchema = z.strictObject({
  campaignId: uuidDto,
});

export const RequestMonsterItemParamsSchema = RequestMonstersParamsSchema.extend({
  monsterId: uuidDto,
});

/**
 * The list holds every monster the viewer reads, small enough for one answer; the frontend filters.
 * `archived` asks for the archived monsters instead (GMs and editors); `assetId` finds the monster
 * of an asset (a search hit names the asset).
 */
export const RequestMonstersQuerySchema = z.strictObject({
  archived: booleanQueryDto.optional(),
  assetId: uuidDto.optional(),
  language: contentLanguageQueryDto,
});

export type RequestMonstersQueryDto = z.infer<typeof RequestMonstersQuerySchema>;
