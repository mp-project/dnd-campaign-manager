import { z } from "zod";

import { CampaignBaseSchema } from "#src/modules/campaigns/domain/dto/BaseCampaignDto";

/**
 * Deleting a campaign for good names it once more: a request that names another campaign (or an
 * old name) is refused, so a mistaken id or a stale page can't delete the wrong one.
 */
export const PurgeCampaignSchema = z.strictObject({
  confirmName: CampaignBaseSchema.shape.name,
});

export type PurgeCampaignDto = z.infer<typeof PurgeCampaignSchema>;
