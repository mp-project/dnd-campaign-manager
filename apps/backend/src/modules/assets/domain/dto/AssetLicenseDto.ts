import { z } from "zod";

import { type ContentLanguage, ContentLanguageSchema } from "#core/content/language";
import { expectedVersionDto, uuidDto } from "#core/http/dto";
import { AssetBaseSchema } from "#src/modules/assets/domain/dto/BaseAssetDto";
import type { AssetRow } from "#src/modules/assets/domain/repository/AssetsRepository";

export const RequestAssetLicenseParamsSchema = z.strictObject({ campaignId: uuidDto, assetId: uuidDto });

export const RequestContentLanguagesParamsSchema = RequestAssetLicenseParamsSchema.pick({ campaignId: true });

/** `expectedVersion` is the version of the asset; `null` takes the statement back. */
export const UpdateAssetLicenseSchema = expectedVersionDto.extend({ license: AssetBaseSchema.shape.license });

/** `expectedVersion` is the version of the asset; `null` takes the statement back. */
export const UpdateAssetLanguageSchema = expectedVersionDto.extend({ language: AssetBaseSchema.shape.language });

export const ResponseContentLanguagesSchema = z.strictObject({
  /** Languages content the reader may read in the campaign is in or translated into. */
  languages: z.array(ContentLanguageSchema),
  /** The one the reader gets content in: asked for by the request, else the campaign's; `null` for the original texts. */
  shown: ContentLanguageSchema.nullable(),
});

/** What is stated about the text of content: the licence it is under, the language it is in and those it is translated into. */
export const ResponseAssetLicenseSchema = z.strictObject({
  assetId: uuidDto,
  assetVersion: z.number().int().positive(),
  assetType: AssetBaseSchema.shape.assetType,
  license: AssetBaseSchema.shape.license,
  language: AssetBaseSchema.shape.language,
  translations: z.array(ContentLanguageSchema),
  /** Whether the reader may state them (whoever may edit the content). */
  editable: z.boolean(),
});

export type UpdateAssetLicenseDto = z.infer<typeof UpdateAssetLicenseSchema>;
export type UpdateAssetLanguageDto = z.infer<typeof UpdateAssetLanguageSchema>;
export type ResponseContentLanguagesDto = z.infer<typeof ResponseContentLanguagesSchema>;
export type ResponseAssetLicenseDto = z.infer<typeof ResponseAssetLicenseSchema>;

export function toAssetLicenseResponse(asset: AssetRow, translations: readonly ContentLanguage[], editable: boolean): ResponseAssetLicenseDto {
  return {
    assetId: asset.id,
    assetVersion: asset.version,
    assetType: asset.assetType,
    license: asset.license,
    language: asset.language,
    translations: [...translations],
    editable,
  };
}
