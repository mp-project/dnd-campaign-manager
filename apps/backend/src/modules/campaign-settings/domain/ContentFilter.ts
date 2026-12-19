import { z } from "zod";

import { type ContentLanguage, ContentLanguageSchema } from "#core/content/language";
import { warnFallback } from "#core/log/warnFallback";

/**
 * How the campaign's content is read: `language` is the one it is shown in where it is translated
 * (`null`: as it was written). Chosen by the game master, for every member; each may switch for
 * themselves.
 */
export const ContentFilterSchema = z.strictObject({ language: ContentLanguageSchema.nullable() });

export type ContentFilter = z.infer<typeof ContentFilterSchema>;

/** The stored choice; nothing stored, or a broken value, means `start` (the language of the campaign's owner). */
export function contentFilterOf(stored: unknown, start: ContentLanguage | null): ContentFilter {
  const parsed = ContentFilterSchema.partial().safeParse(stored ?? {});

  if (!parsed.success) warnFallback(parsed.error, "Stored content filter no longer fits its schema; default used", {});

  return { language: parsed.data?.language === undefined ? start : parsed.data.language };
}
