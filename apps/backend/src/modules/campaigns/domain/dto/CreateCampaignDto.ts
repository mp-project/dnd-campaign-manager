import { z } from "zod";

import { uuidDto } from "#core/http/dto";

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
    /**
     * Official content packages the campaign takes along (those offered when creating a campaign);
     * built one after another once the campaign is there, while it is read-only `IMPORTING`.
     */
    officialPackages: z.array(uuidDto).max(10).default([]),
  })
  .transform((value) => ({
    ...value,
    description: value.description ?? null,
  }));

export type CreateCampaignDto = Omit<z.infer<typeof CreateCampaignSchema>, "officialContent" | "officialPackages"> & {
  officialContent?: boolean;
  officialPackages?: string[];
};
