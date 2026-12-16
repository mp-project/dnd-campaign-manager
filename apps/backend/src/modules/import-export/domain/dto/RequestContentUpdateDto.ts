import { z } from "zod";

import { uuidDto } from "#core/http/dto";

export const RequestContentUpdatesParamsSchema = z.strictObject({ campaignId: uuidDto });

export const RequestContentUpdateParamsSchema = RequestContentUpdatesParamsSchema.extend({ installId: uuidDto });

/** Content of the campaign whose origin is asked for, at most 100 at a time. */
export const RequestContentOriginsSchema = z.strictObject({
  assetIds: z.array(uuidDto).min(1).max(100),
});
