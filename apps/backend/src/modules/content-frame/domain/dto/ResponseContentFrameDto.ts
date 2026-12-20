import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { AssetBaseSchema, ResponseAssetLicenseSchema } from "#src/modules/assets/index";
import { ResponseContentOriginSchema } from "#src/modules/import-export/index";
import { ResponseAssetCoverSchema } from "#src/modules/media/index";

/** Everything a window around content shows besides the content's own body. */
export const ResponseContentFrameSchema = z.strictObject({
  assetId: uuidDto,
  assetType: AssetBaseSchema.shape.assetType,
  /** The id its module's routes know it by; null where the type has none of its own. */
  contentId: uuidDto.nullable(),
  name: AssetBaseSchema.shape.title,
  status: AssetBaseSchema.shape.status,
  facet: z.string().nullable(),
  license: ResponseAssetLicenseSchema,
  /** The package it came from; null for content made in the campaign. */
  origin: ResponseContentOriginSchema.nullable(),
  /** Its cover with links in both sizes; null without one the viewer may see. */
  cover: ResponseAssetCoverSchema.nullable(),
});

export type ResponseContentFrameDto = z.infer<typeof ResponseContentFrameSchema>;
