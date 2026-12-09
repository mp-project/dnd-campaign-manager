import { z } from "zod";

import { CampaignSettingsBaseSchema } from "#src/modules/campaign-settings/domain/dto/BaseCampaignSettingsDto";
import { ReputationSettingsSchema } from "#src/modules/campaign-settings/domain/ReputationSettings";

/** Changes the sent reputation settings; `expectedVersion` 0 while nothing was stored yet. */
export const UpdateReputationSettingsSchema = ReputationSettingsSchema.partial()
  .extend({ expectedVersion: z.coerce.number().pipe(CampaignSettingsBaseSchema.shape.version) })
  .refine((value) => Object.keys(value).some((key) => key !== "expectedVersion"), {
    message: "At least one setting must be sent",
  });

export type UpdateReputationSettingsDto = z.infer<typeof UpdateReputationSettingsSchema>;
