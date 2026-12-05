import { z } from "zod";

/** The owner's choice of active campaigns that stay writable (at most the plan's limit). */
export const ChooseWritableCampaignsSchema = z.strictObject({
  campaignIds: z.array(z.uuid()).max(100),
});

/**
 * The account's own active campaigns in the order they stay writable over the plan: chosen ones
 * (`kept`) first, then the oldest; `readOnly` for those beyond `limit`.
 */
export const ResponseWritableCampaignsSchema = z.strictObject({
  limit: z.number().int().min(0),
  campaigns: z.array(
    z.strictObject({
      campaignId: z.uuid(),
      name: z.string(),
      kept: z.boolean(),
      readOnly: z.boolean(),
    }),
  ),
});

export type ChooseWritableCampaignsDto = z.infer<typeof ChooseWritableCampaignsSchema>;
export type ResponseWritableCampaignsDto = z.infer<typeof ResponseWritableCampaignsSchema>;
