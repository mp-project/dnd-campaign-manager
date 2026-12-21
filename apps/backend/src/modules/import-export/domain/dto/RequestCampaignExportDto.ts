import { z } from "zod";

import { uuidDto } from "#core/http/dto";

export const RequestCampaignExportsParamsSchema = z.strictObject({ campaignId: uuidDto });

export const RequestCampaignExportParamsSchema = RequestCampaignExportsParamsSchema.extend({ exportId: uuidDto });
