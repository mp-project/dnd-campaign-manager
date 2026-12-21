import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { OFFICIAL_CONTENT_KINDS } from "#src/modules/import-export/imports/contentClosure";

export const RequestContentUpdatesParamsSchema = z.strictObject({ campaignId: uuidDto });

export const RequestContentUpdateParamsSchema = RequestContentUpdatesParamsSchema.extend({ installId: uuidDto });

/** Which kind of the official content to take over (with what it names); without one all of it. */
export const RequestOfficialContentSchema = z.strictObject({ kind: z.enum(OFFICIAL_CONTENT_KINDS).optional() }).nullish();

/** Content of the campaign whose origin is asked for, at most 100 at a time. */
export const RequestContentOriginsSchema = z.strictObject({
  assetIds: z.array(uuidDto).min(1).max(100),
});
