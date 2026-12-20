import { z } from "zod";

import { uuidDto } from "#core/http/dto";

export const RequestGameTableParamsSchema = z.strictObject({ campaignId: uuidDto });

export const RequestGameTableVisitParamsSchema = RequestGameTableParamsSchema.extend({ visitId: uuidDto });

export const RequestGameTableEffectParamsSchema = RequestGameTableVisitParamsSchema.extend({ effectKey: z.string().min(1).max(40) });
