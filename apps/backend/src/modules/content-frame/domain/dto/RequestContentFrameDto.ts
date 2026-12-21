import { z } from "zod";

import { uuidDto } from "#core/http/dto";

export const RequestContentFrameParamsSchema = z.strictObject({ campaignId: uuidDto, assetId: uuidDto });

export type RequestContentFrameParamsDto = z.infer<typeof RequestContentFrameParamsSchema>;
