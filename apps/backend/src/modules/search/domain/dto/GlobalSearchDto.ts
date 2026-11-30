import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { ResponseCampaignListItemSchema } from "#src/modules/campaigns/domain/dto/ResponseCampaignDto";

/** The general search of the app (quick search in the top bars), from two characters. */
export const RequestGlobalSearchQuerySchema = z.strictObject({
  q: z.string().trim().min(2).max(200),
});

/**
 * What the general search finds outside content: the account's campaigns (by name or member) and
 * the people it plays with. Content of the campaigns comes kind by kind with its pages.
 */
export const ResponseGlobalSearchSchema = z.strictObject({
  campaigns: z.array(ResponseCampaignListItemSchema),
  people: z.array(
    z.strictObject({
      userId: uuidDto,
      displayName: z.string(),
      userTag: z.string(),
      campaigns: z.array(
        z.strictObject({
          id: uuidDto,
          name: z.string(),
          slug: z.string(),
          role: z.enum(["OWNER", "EDITOR", "PLAYER"]),
        }),
      ),
    }),
  ),
});

export type RequestGlobalSearchQueryDto = z.infer<typeof RequestGlobalSearchQuerySchema>;
export type ResponseGlobalSearchDto = z.infer<typeof ResponseGlobalSearchSchema>;
