import { z } from "zod";

import { ContentLanguageSchema } from "#core/content/language";
import { expectedVersionDto, uuidDto } from "#core/http/dto";
import { AssetBaseSchema } from "#src/modules/assets/domain/dto/BaseAssetDto";
import type { AssetRow } from "#src/modules/assets/domain/repository/AssetsRepository";

export const RequestAssetLicenseParamsSchema = z.strictObject({ campaignId: uuidDto, assetId: uuidDto });

export const RequestContentLanguagesParamsSchema = RequestAssetLicenseParamsSchema.pick({ campaignId: true });

/** `expectedVersion` is the version of the asset; `null` takes the statement back. */
export const UpdateAssetLicenseSchema = expectedVersionDto.extend({ license: AssetBaseSchema.shape.license });

/** `expectedVersion` is the version of the asset; `null` takes the statement back. */
export const UpdateAssetLanguageSchema = expectedVersionDto.extend({ language: AssetBaseSchema.shape.language });

/** The same content in another language (`null`: it stands alone again); `expectedVersion` is the version of the asset. */
export const UpdateAssetTranslationSchema = expectedVersionDto.extend({ otherAssetId: uuidDto.nullable() });

/** Another language version of the same content, as the reader may open it. */
const LanguageVersionSchema = z.strictObject({
  assetId: uuidDto,
  name: AssetBaseSchema.shape.title,
  language: ContentLanguageSchema,
});

export const ResponseContentLanguagesSchema = z.strictObject({
  /** Languages stated for content the reader may read in the campaign. */
  languages: z.array(ContentLanguageSchema),
});

/** What is stated about the text of content: the licence it is under, the language it is in and its other language versions. */
export const ResponseAssetLicenseSchema = z.strictObject({
  assetId: uuidDto,
  assetVersion: z.number().int().positive(),
  assetType: AssetBaseSchema.shape.assetType,
  license: AssetBaseSchema.shape.license,
  language: AssetBaseSchema.shape.language,
  versions: z.array(LanguageVersionSchema),
  /** Whether the reader may state them (whoever may edit the content). */
  editable: z.boolean(),
});

export type UpdateAssetLicenseDto = z.infer<typeof UpdateAssetLicenseSchema>;
export type UpdateAssetLanguageDto = z.infer<typeof UpdateAssetLanguageSchema>;
export type UpdateAssetTranslationDto = z.infer<typeof UpdateAssetTranslationSchema>;
export type ResponseContentLanguagesDto = z.infer<typeof ResponseContentLanguagesSchema>;
export type ResponseAssetLicenseDto = z.infer<typeof ResponseAssetLicenseSchema>;

export function toAssetLicenseResponse(asset: AssetRow, versions: readonly AssetRow[], editable: boolean): ResponseAssetLicenseDto {
  return {
    assetId: asset.id,
    assetVersion: asset.version,
    assetType: asset.assetType,
    license: asset.license,
    language: asset.language,
    versions: versions.flatMap(({ id, title, language }) => (language ? [{ assetId: id, name: title, language }] : [])),
    editable,
  };
}
