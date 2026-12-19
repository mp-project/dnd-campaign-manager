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

export const RequestAssetTranslationsParamsSchema = RequestAssetTranslationParamsSchema.omit({ assetId: true });

export const RequestAssetTranslationsQuerySchema = z.strictObject({
  assetType: AssetBaseSchema.shape.assetType.optional(),
  /** The last content of the page before (`after` of its answer). */
  after: uuidDto.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(25),
});

/** One page of the campaign's content with its texts, for a translation file. */
export const ResponseAssetTranslationsSchema = z.strictObject({
  data: z.array(
    ResponseAssetTranslationSchema.extend({
      /** The content it was taken over from, so a file finds it in other campaigns holding the same. */
      originAssetId: uuidDto.nullable(),
    }),
  ),
  after: uuidDto.nullable(),
});

/** The translated texts of one piece of content in a file; what is left out stays as it is. */
const ImportedTranslationSchema = z.strictObject({
  assetId: uuidDto.nullable(),
  originAssetId: uuidDto.nullable(),
  assetType: AssetBaseSchema.shape.assetType,
  /** The content's name in the original, to find it where the ids are unknown. */
  title: z.string().trim().min(1).max(200),
  texts: z
    .array(
      z.strictObject({
        path: z.string().min(1).max(500),
        /** The original this was translated from; `null`: not known. */
        original: z.string().max(100_000).nullable(),
        translation: z.string().trim().min(1).max(100_000),
      }),
    )
    .max(1000),
});

export const ImportAssetTranslationsSchema = z.strictObject({
  /** False only tells what would happen. */
  apply: z.boolean(),
  /** Whether texts are taken whose original changed since they were translated. */
  outdated: z.boolean(),
  entries: z.array(ImportedTranslationSchema).min(1).max(25),
});

const ImportedTranslationResultSchema = z.strictObject({
  /** The campaign's content the entry was found to be; `null`: none. */
  assetId: uuidDto.nullable(),
  title: z.string(),
  status: z.enum(["NEW", "CHANGED", "UNCHANGED", "UNMATCHED", "REFUSED"]),
  /** Why it was refused; `ambiguous`: several contents have its name. */
  reason: z.enum(["archived", "originalLanguageMissing", "translationLanguageTaken", "ambiguous", "changedMeanwhile"]).nullable(),
  /** How many texts are new or differ from the translation held now. */
  changed: z.number().int().min(0),
  /** Texts left out (`OUTDATED` ones are taken when asked for). */
  issues: z.array(z.strictObject({ path: z.string(), code: z.enum(["UNKNOWN_TEXT", "TOO_LONG", "OUTDATED"]) })),
});

export const ResponseImportedTranslationsSchema = z.strictObject({ entries: z.array(ImportedTranslationResultSchema) });

export type RequestAssetTranslationsQueryDto = z.infer<typeof RequestAssetTranslationsQuerySchema>;
export type ResponseAssetTranslationsDto = z.infer<typeof ResponseAssetTranslationsSchema>;
export type ImportedTranslationDto = z.infer<typeof ImportedTranslationSchema>;
export type ImportAssetTranslationsDto = z.infer<typeof ImportAssetTranslationsSchema>;
export type ImportedTranslationResultDto = z.infer<typeof ImportedTranslationResultSchema>;
export type ResponseImportedTranslationsDto = z.infer<typeof ResponseImportedTranslationsSchema>;
