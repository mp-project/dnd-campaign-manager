import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { ResponseCampaignImportSchema } from "#src/modules/import-export/index";

/**
 * Copies content of the actor's library into the campaign: the chosen content (`assetIds`) or the
 * content of one of the actor's library entries (`packageId`), exactly one of both.
 */
export const CopyFromLibrarySchema = z
  .strictObject({
    assetIds: z.array(uuidDto).min(1).max(100).optional(),
    packageId: uuidDto.optional(),
  })
  .refine((value) => (value.assetIds === undefined) !== (value.packageId === undefined), {
    message: "Name either the content or a library entry",
  });

/** Copies content of the campaign into the actor's library. */
export const SaveToLibrarySchema = z.strictObject({ assetIds: z.array(uuidDto).min(1).max(100) });

/**
 * `PREPARING`: the library entry holding the content is being built (realtime `marketplace` tells
 * the author when it is done; ask again). `STARTED`: the campaign's import of it (`import`) started.
 */
export const ResponseLibraryCopySchema = z.strictObject({
  status: z.enum(["PREPARING", "STARTED"]),
  packageId: uuidDto,
  import: ResponseCampaignImportSchema.nullable(),
});

export type CopyFromLibraryDto = z.infer<typeof CopyFromLibrarySchema>;
export type SaveToLibraryDto = z.infer<typeof SaveToLibrarySchema>;
export type ResponseLibraryCopyDto = z.infer<typeof ResponseLibraryCopySchema>;
