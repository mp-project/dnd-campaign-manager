import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { AssetBaseSchema } from "#src/modules/assets/domain/dto/BaseAssetDto";

/** Up to 100 asset ids at once (a page with many mentions asks once). */
export const LookupAssetsSchema = z.strictObject({
  ids: z.array(uuidDto).min(1).max(100),
});

/**
 * The current name, short description and kind of each id the viewer may read; ids it may not read, or that are gone,
 * are left out, so a mention of them shows as gone without telling which.
 */
export const ResponseLookupAssetsSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      id: uuidDto,
      assetType: AssetBaseSchema.shape.assetType,
      name: AssetBaseSchema.shape.title,
      summary: AssetBaseSchema.shape.summary,
      status: AssetBaseSchema.shape.status,
      /** The group within the type (notes: the category), as in the search. */
      facet: z.string().nullable(),
    }),
  ),
});

export type LookupAssetsDto = z.infer<typeof LookupAssetsSchema>;
export type ResponseLookupAssetsDto = z.infer<typeof ResponseLookupAssetsSchema>;
