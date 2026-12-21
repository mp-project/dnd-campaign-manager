import { z } from "zod";

import { isoDateTimeDto } from "#core/http/dto";
import { CampaignFlagBaseSchema } from "#src/modules/campaign-state/domain/dto/BaseCampaignFlagDto";
import type { CampaignFlagRow } from "#src/modules/campaign-state/domain/entities/CampaignFlagsTable";

/** A story flag for game masters, editors and administrators (players never learn of flags). */
export const ResponseCampaignFlagSchema = CampaignFlagBaseSchema.pick({
  id: true,
  name: true,
  description: true,
  isSet: true,
  setAt: true,
}).extend({
  version: z.number().int().positive(),
  updatedAt: isoDateTimeDto,
});

/** Every flag of the campaign in one answer, by name. */
export const ResponseCampaignFlagListSchema = z.strictObject({
  data: z.array(ResponseCampaignFlagSchema),
});

export type ResponseCampaignFlagDto = z.infer<typeof ResponseCampaignFlagSchema>;
export type ResponseCampaignFlagListDto = z.infer<typeof ResponseCampaignFlagListSchema>;

export function toCampaignFlagResponse(row: CampaignFlagRow): ResponseCampaignFlagDto {
  return {
    id: row.id,
    version: row.version,
    name: row.name,
    description: row.description,
    isSet: row.isSet,
    setAt: row.setAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}
