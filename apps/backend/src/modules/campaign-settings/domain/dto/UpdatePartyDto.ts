import { z } from "zod";

import { CampaignSettingsBaseSchema } from "#src/modules/campaign-settings/domain/dto/BaseCampaignSettingsDto";
import { PartySchema } from "#src/modules/campaign-settings/domain/Party";

/** Changes the sent parts of the group; `expectedVersion` 0 while nothing was stored yet. */
export const UpdatePartySchema = PartySchema.partial()
  .extend({ expectedVersion: z.coerce.number().pipe(CampaignSettingsBaseSchema.shape.version) })
  .refine((value) => Object.keys(value).some((key) => key !== "expectedVersion"), {
    message: "At least one setting must be sent",
  });

export type UpdatePartyDto = z.infer<typeof UpdatePartySchema>;
