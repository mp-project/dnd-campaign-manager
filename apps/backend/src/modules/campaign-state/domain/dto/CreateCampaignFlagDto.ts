import type { z } from "zod";

import { CampaignFlagBaseSchema } from "#src/modules/campaign-state/domain/dto/BaseCampaignFlagDto";

/** A new flag; unset unless `isSet` says otherwise. */
export const CreateCampaignFlagSchema = CampaignFlagBaseSchema.pick({ name: true }).extend({
  description: CampaignFlagBaseSchema.shape.description.optional(),
  isSet: CampaignFlagBaseSchema.shape.isSet.default(false),
});

export type CreateCampaignFlagDto = z.infer<typeof CreateCampaignFlagSchema>;
