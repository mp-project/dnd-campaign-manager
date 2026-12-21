import { z } from "zod";

import { ContentLanguageSchema } from "#core/content/language";

/** Texts by where they lie in the content (`#core/content/contentTexts`). */
export const translationTextsDto = z.record(z.string().min(1).max(500), z.string().trim().min(1).max(100_000));

/** Content in another language as files and copies carry it; `null` and missing texts are the original's. */
const ContentTranslationSchema = z.strictObject({
  title: z.string().trim().min(1).max(200).nullable(),
  summary: z.string().trim().max(500).nullable(),
  texts: translationTextsDto,
});

/** The translations of content by language (`asset.translations` of exports). */
export const ContentTranslationsSchema = z.partialRecord(ContentLanguageSchema, ContentTranslationSchema);

export type ContentTranslation = z.infer<typeof ContentTranslationSchema>;
export type ContentTranslations = z.infer<typeof ContentTranslationsSchema>;
