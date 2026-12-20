import { z } from "zod";

import { CampaignSettingsBaseSchema } from "#src/modules/campaign-settings/domain/dto/BaseCampaignSettingsDto";
import { GameTableSettingsSchema } from "#src/modules/campaign-settings/domain/GameTableSettings";

/** Changes how the game table looks; `expectedVersion` 0 while nothing was stored yet. */
export const UpdateGameTableSettingsSchema = GameTableSettingsSchema.partial()
  .extend({ expectedVersion: z.coerce.number().pipe(CampaignSettingsBaseSchema.shape.version) })
  .refine((value) => Object.keys(value).some((key) => key !== "expectedVersion"), {
    message: "At least one setting must be sent",
  });

export type UpdateGameTableSettingsDto = z.infer<typeof UpdateGameTableSettingsSchema>;
