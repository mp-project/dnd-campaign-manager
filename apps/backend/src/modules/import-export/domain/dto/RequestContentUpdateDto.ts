import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { OFFICIAL_CONTENT_KINDS } from "#src/modules/import-export/imports/contentClosure";

export const RequestContentUpdatesParamsSchema = z.strictObject({ campaignId: uuidDto });

export const RequestContentUpdateParamsSchema = RequestContentUpdatesParamsSchema.extend({ installId: uuidDto });

/**
 * Which kind of the official content to take over, or which pieces of it (their official ids, as
 * `GET …/official-content` lists them), each with what it names; without either all of it.
 */
export const RequestOfficialContentSchema = z
  .strictObject({ kind: z.enum(OFFICIAL_CONTENT_KINDS).optional(), assetIds: z.array(uuidDto).min(1).max(200).optional() })
  .nullish();

/** One kind of the official content. */
export const RequestOfficialEntriesQuerySchema = z.strictObject({ kind: z.enum(OFFICIAL_CONTENT_KINDS) });

/** That kind by name, each with whether the campaign holds a copy already. */
export const ResponseOfficialEntriesSchema = z.strictObject({
  data: z.array(z.strictObject({ assetId: uuidDto, name: z.string(), summary: z.string().nullable(), held: z.boolean() })),
});

/** Content of the campaign whose origin is asked for, at most 100 at a time. */
export const RequestContentOriginsSchema = z.strictObject({
  assetIds: z.array(uuidDto).min(1).max(100),
});
