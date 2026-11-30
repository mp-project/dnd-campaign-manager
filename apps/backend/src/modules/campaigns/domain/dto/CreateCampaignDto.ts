import { z } from "zod";

import { CampaignBaseSchema } from "#src/modules/campaigns/domain/dto/BaseCampaignDto";

export const CreateCampaignSchema = CampaignBaseSchema.pick({
  name: true,
  slug: true,
  description: true,
  rulesetId: true,
  ownerUserId: true,
})
  .partial({ slug: true, description: true, ownerUserId: true })
  .transform((value) => ({
    ...value,
    description: value.description ?? null,
  }));

export type CreateCampaignDto = z.infer<typeof CreateCampaignSchema>;
