import { z } from "zod";

import { ContentFilterSchema } from "#src/modules/campaign-settings/domain/ContentFilter";
import { CampaignSettingsBaseSchema } from "#src/modules/campaign-settings/domain/dto/BaseCampaignSettingsDto";

/** Changes the language content lists start with; `expectedVersion` 0 while nothing was stored yet. */
export const UpdateContentFilterSchema = ContentFilterSchema.extend({
  expectedVersion: z.coerce.number().pipe(CampaignSettingsBaseSchema.shape.version),
});

export type UpdateContentFilterDto = z.infer<typeof UpdateContentFilterSchema>;
