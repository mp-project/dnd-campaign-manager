import { z } from "zod";

import { ContentLanguageSchema } from "#core/content/language";
import { translationTextsDto } from "#core/content/translations";
import { baseEntityResponseDto, uuidDto } from "#core/http/dto";
import { AssetBaseSchema } from "#src/modules/assets/domain/dto/BaseAssetDto";

export const AssetTranslationBaseSchema = z.strictObject({
  ...baseEntityResponseDto.shape,
  campaignId: uuidDto,
  assetId: uuidDto,
  language: ContentLanguageSchema,
  title: AssetBaseSchema.shape.title.nullable(),
  summary: AssetBaseSchema.shape.summary,
  texts: translationTextsDto,
});

export const RequestAssetTranslationParamsSchema = z.strictObject({
  campaignId: uuidDto,
  assetId: uuidDto,
  language: ContentLanguageSchema,
});

/**
 * The whole translation: each text by its `path` (`title`, `summary` and the content's own). What is
 * left out is the original's; without any text the translation is removed. `expectedVersion` is the
 * version of the translation, `null` while there is none.
 */
export const UpdateAssetTranslationSchema = z.strictObject({
  expectedVersion: z.number().int().positive().nullable(),
  texts: translationTextsDto,
});

const TranslatableTextSchema = z.strictObject({
  path: z.string(),
  /** Where texts like it lie (`sections.*.title`), for naming the field. */
  pattern: z.string(),
  /** The names of the elements it lies in, from outside to inside. */
  within: z.array(z.string()),
  kind: z.enum(["line", "markdown"]),
  maxLength: z.number().int().positive(),
  original: z.string(),
  /** The text in the translation's language; `null`: the original is shown. */
  translation: z.string().nullable(),
});

/** What translating content needs: every text of it, original next to translation. */
export const ResponseAssetTranslationSchema = z.strictObject({
  assetId: uuidDto,
  assetType: AssetBaseSchema.shape.assetType,
  /** The content's own language; `null`: not stated, then it can't be translated yet. */
  originalLanguage: ContentLanguageSchema.nullable(),
  language: ContentLanguageSchema,
  version: z.number().int().positive().nullable(),
  texts: z.array(TranslatableTextSchema),
});

export type UpdateAssetTranslationDto = z.infer<typeof UpdateAssetTranslationSchema>;
export type ResponseAssetTranslationDto = z.infer<typeof ResponseAssetTranslationSchema>;
