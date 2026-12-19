import { z } from "zod";

import { expectedVersionDto, uuidDto } from "#core/http/dto";
import { AssetBaseSchema } from "#src/modules/assets/domain/dto/BaseAssetDto";
import type { AssetRow } from "#src/modules/assets/domain/repository/AssetsRepository";

export const RequestAssetLicenseParamsSchema = z.strictObject({ campaignId: uuidDto, assetId: uuidDto });

/** `expectedVersion` is the version of the asset; `null` takes the statement back. */
export const UpdateAssetLicenseSchema = expectedVersionDto.extend({ license: AssetBaseSchema.shape.license });

export const ResponseAssetLicenseSchema = z.strictObject({
  assetId: uuidDto,
  assetVersion: z.number().int().positive(),
  license: AssetBaseSchema.shape.license,
  /** Whether the reader may state it (whoever may edit the content). */
  editable: z.boolean(),
});

export type UpdateAssetLicenseDto = z.infer<typeof UpdateAssetLicenseSchema>;
export type ResponseAssetLicenseDto = z.infer<typeof ResponseAssetLicenseSchema>;

export function toAssetLicenseResponse(asset: AssetRow, editable: boolean): ResponseAssetLicenseDto {
  return { assetId: asset.id, assetVersion: asset.version, license: asset.license, editable };
}
