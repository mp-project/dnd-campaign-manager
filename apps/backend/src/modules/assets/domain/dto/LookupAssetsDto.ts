import { z } from "zod";

import { UnavailableReferenceSchema } from "#core/content/unavailable";
import { uuidDto } from "#core/http/dto";
import { AssetBaseSchema } from "#src/modules/assets/domain/dto/BaseAssetDto";

/** Up to 100 asset ids at once (a page with many mentions asks once). */
export const LookupAssetsSchema = z.strictObject({
  ids: z.array(uuidDto).min(1).max(100),
});

/**
 * The current name, short description and kind of each id the viewer may read; the others come in
 * `unavailable` with the reason the viewer may know (`UnavailableReason`), so a reference shows a
 * warning instead of vanishing. Hidden and gone ids are both `UNAVAILABLE`.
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
  unavailable: z.array(UnavailableReferenceSchema),
});

export type LookupAssetsDto = z.infer<typeof LookupAssetsSchema>;
export type ResponseLookupAssetsDto = z.infer<typeof ResponseLookupAssetsSchema>;
