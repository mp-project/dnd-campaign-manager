import { z } from "zod";

import { CampaignSettingsBaseSchema } from "#src/modules/campaign-settings/domain/dto/BaseCampaignSettingsDto";
import { ProgressionSchema } from "#src/modules/campaign-settings/domain/Progression";

/** Changes the sent parts of the progression setting; `expectedVersion` 0 while nothing was stored yet. */
export const UpdateProgressionSchema = ProgressionSchema.partial()
  .extend({ expectedVersion: z.coerce.number().pipe(CampaignSettingsBaseSchema.shape.version) })
  .refine((value) => Object.keys(value).some((key) => key !== "expectedVersion"), {
    message: "At least one setting must be sent",
  });

export type UpdateProgressionDto = z.infer<typeof UpdateProgressionSchema>;
