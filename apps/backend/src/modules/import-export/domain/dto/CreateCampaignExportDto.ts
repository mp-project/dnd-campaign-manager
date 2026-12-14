import type { z } from "zod";

import { CampaignExportBaseSchema } from "#src/modules/import-export/domain/dto/BaseCampaignExportDto";

export const CreateCampaignExportSchema = CampaignExportBaseSchema.pick({ includeMedia: true });

export type CreateCampaignExportDto = z.infer<typeof CreateCampaignExportSchema>;
