import { z } from "zod";

import { uuidDto } from "#core/http/dto";

export const RequestCampaignFlagsParamsSchema = z.strictObject({ campaignId: uuidDto });

export const RequestCampaignFlagParamsSchema = RequestCampaignFlagsParamsSchema.extend({ flagId: uuidDto });
