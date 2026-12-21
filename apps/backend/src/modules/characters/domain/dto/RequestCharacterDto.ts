import { z } from "zod";

import { booleanQueryDto, uuidDto } from "#core/http/dto";

export const RequestCharactersParamsSchema = z.strictObject({
  campaignId: uuidDto,
});

export const RequestCharacterItemParamsSchema = RequestCharactersParamsSchema.extend({
  characterId: uuidDto,
});

/** An item (instance) in a character's inventory. */
export const RequestInventoryItemParamsSchema = RequestCharacterItemParamsSchema.extend({
  instanceId: uuidDto,
});

/**
 * The list holds every character of the campaign the viewer reads (a group is small, one answer).
 * `archived` asks for the archived ones instead (those the viewer may change); `playerId` the
 * characters of one player; `assetId` the character of an asset (a search hit names the asset).
 */
export const RequestCharactersQuerySchema = z.strictObject({
  archived: booleanQueryDto.optional(),
  playerId: uuidDto.optional(),
  assetId: uuidDto.optional(),
});

export type RequestCharactersQueryDto = z.infer<typeof RequestCharactersQuerySchema>;
