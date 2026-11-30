import { z } from "zod";

import { CampaignSettingsBaseSchema } from "#src/modules/campaign-settings/domain/dto/BaseCampaignSettingsDto";
import { PlayerRightsSchema } from "#src/modules/campaign-settings/domain/PlayerRights";

/** Changes the sent player rights; `expectedVersion` 0 while nothing was stored yet. */
export const UpdatePlayerRightsSchema = PlayerRightsSchema.partial()
  .extend({ expectedVersion: z.coerce.number().pipe(CampaignSettingsBaseSchema.shape.version) })
  .refine((value) => Object.keys(value).some((key) => key !== "expectedVersion"), {
    message: "At least one player right must be sent",
  });

export type UpdatePlayerRightsDto = z.infer<typeof UpdatePlayerRightsSchema>;
