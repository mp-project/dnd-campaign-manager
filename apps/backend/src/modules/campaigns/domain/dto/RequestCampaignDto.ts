import { z } from "zod";

import { booleanQueryDto, paginationDto, uuidDto } from "#core/http/dto";
import { CampaignBaseSchema } from "#src/modules/campaigns/domain/dto/BaseCampaignDto";

const RequestCampaignListFilterSchema = z.strictObject({
  /** `true` lists only archived campaigns (to restore them), otherwise only those not archived. */
  archived: booleanQueryDto.default(false),
  status: CampaignBaseSchema.shape.status.optional(),
  /** Name of the campaign, or display name / user tag of a member (the game master included). */
  search: z.string().trim().min(1).max(160).optional(),
  userId: uuidDto.optional(),
});

export const RequestCampaignListQuerySchema =
  RequestCampaignListFilterSchema.merge(paginationDto);

export const RequestCampaignParamsSchema = z.strictObject({
  campaignId: uuidDto,
});

export type RequestCampaignDto = {
  listQuery: z.infer<typeof RequestCampaignListQuerySchema>;
  params: z.infer<typeof RequestCampaignParamsSchema>;
};
