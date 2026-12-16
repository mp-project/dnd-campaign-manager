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
  .extend({
    /** Take over the official rule content fitting the ruleset as the campaign's own copy. */
    officialContent: z.boolean().default(true),
  })
  .transform((value) => ({
    ...value,
    description: value.description ?? null,
  }));

export type CreateCampaignDto = Omit<z.infer<typeof CreateCampaignSchema>, "officialContent"> & { officialContent?: boolean };
