import { z } from "zod";

import { CampaignSettingsBaseSchema } from "#src/modules/campaign-settings/domain/dto/BaseCampaignSettingsDto";
import { TableRulesSchema } from "#src/modules/campaign-settings/domain/TableRules";

/** Changes the sent parts of the table rules; `expectedVersion` 0 while nothing was stored yet. */
export const UpdateTableRulesSchema = TableRulesSchema.partial()
  .extend({ expectedVersion: z.coerce.number().pipe(CampaignSettingsBaseSchema.shape.version) })
  .refine((value) => Object.keys(value).some((key) => key !== "expectedVersion"), {
    message: "At least one part of the table rules must be sent",
  });

export type UpdateTableRulesDto = z.infer<typeof UpdateTableRulesSchema>;
