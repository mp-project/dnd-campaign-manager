import { z } from "zod";

import { uuidDto } from "#core/http/dto";

export const RequestCampaignSettingsParamsSchema = z.strictObject({
  campaignId: uuidDto,
});
