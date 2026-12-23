import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { ResponseAssetCoverSchema } from "#src/modules/media/domain/dto/AssetCoversDto";
import { mediaVariantDto } from "#src/modules/media/domain/dto/RequestMediaDto";

/** One list page of content at most. */
const ASSET_PICTURES_MAX_IDS = 100;

/** The content whose pictures are asked for; with `variants` each picture brings its links in these sizes. */
export const ListAssetPicturesSchema = z.strictObject({
  assetIds: z.array(uuidDto).min(1).max(ASSET_PICTURES_MAX_IDS),
  variants: z.array(mediaVariantDto).max(2).default([]),
});

/** One picture of a content: its cover or one of its further pictures, with the texts it is shown with. */
const ResponseAssetPictureSchema = ResponseAssetCoverSchema.extend({
  assignmentId: uuidDto,
  role: z.enum(["COVER", "GALLERY"]),
  title: z.string().nullable(),
  caption: z.string().nullable(),
});

/** By asset in the order asked, each with its cover first and then its further pictures in their order. */
export const ResponseAssetPictureListSchema = z.strictObject({
  data: z.array(ResponseAssetPictureSchema),
});

export type ListAssetPicturesDto = z.infer<typeof ListAssetPicturesSchema>;
export type ResponseAssetPictureDto = z.infer<typeof ResponseAssetPictureSchema>;
export type ResponseAssetPictureListDto = z.infer<typeof ResponseAssetPictureListSchema>;
