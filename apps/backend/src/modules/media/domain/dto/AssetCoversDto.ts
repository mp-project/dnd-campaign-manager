import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { PictureCropSchema } from "#src/modules/media/domain/dto/BaseMediaDto";

/** One list page of content at most. */
const ASSET_COVERS_MAX_IDS = 100;

/** `role` picks the picture: the cover (default), a place's map or an encounter's battle map. */
export const ListAssetCoversSchema = z.strictObject({
  assetIds: z.array(uuidDto).min(1).max(ASSET_COVERS_MAX_IDS),
  role: z.enum(["COVER", "MAP", "BATTLEMAP"]).default("COVER"),
});

/** The cover of one asset: the file to ask a link for, and the text that stands for the picture. */
const ResponseAssetCoverSchema = z.strictObject({
  assetId: uuidDto,
  mediaId: uuidDto,
  altText: z.string().nullable(),
  crop: PictureCropSchema.nullable(),
});

/** Assets without a cover the viewer may see, or that the viewer may not read, are left out. */
export const ResponseAssetCoverListSchema = z.strictObject({
  data: z.array(ResponseAssetCoverSchema),
});

export type ResponseAssetCoverDto = z.infer<typeof ResponseAssetCoverSchema>;
export type ListAssetCoversDto = z.infer<typeof ListAssetCoversSchema>;
export type ResponseAssetCoverListDto = z.infer<typeof ResponseAssetCoverListSchema>;
