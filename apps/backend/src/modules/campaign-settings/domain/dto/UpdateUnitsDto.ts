import { z } from "zod";

import { CampaignSettingsBaseSchema } from "#src/modules/campaign-settings/domain/dto/BaseCampaignSettingsDto";
import { UnitsSchema } from "#src/modules/campaign-settings/domain/Units";

/** Changes the sent units; `expectedVersion` 0 while nothing was stored yet. */
export const UpdateUnitsSchema = UnitsSchema.partial()
  .extend({ expectedVersion: z.coerce.number().pipe(CampaignSettingsBaseSchema.shape.version) })
  .refine((value) => Object.keys(value).some((key) => key !== "expectedVersion"), {
    message: "At least one unit must be sent",
  });

export type UpdateUnitsDto = z.infer<typeof UpdateUnitsSchema>;
