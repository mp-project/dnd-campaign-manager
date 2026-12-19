import { z } from "zod";

import { type ContentLanguage, ContentLanguageSchema } from "#core/content/language";
import { warnFallback } from "#core/log/warnFallback";

/**
 * Which content lists and pickers start with: `language` leaves out content stated to be in another
 * one (`null`: every language). Chosen by the game master, read by every member; the lists' filter
 * still shows the rest.
 */
export const ContentFilterSchema = z.strictObject({ language: ContentLanguageSchema.nullable() });

export type ContentFilter = z.infer<typeof ContentFilterSchema>;

/** The stored filter; nothing stored, or a broken value, means `start` (the language of the campaign's owner). */
export function contentFilterOf(stored: unknown, start: ContentLanguage | null): ContentFilter {
  const parsed = ContentFilterSchema.partial().safeParse(stored ?? {});

  if (!parsed.success) warnFallback(parsed.error, "Stored content filter no longer fits its schema; default used", {});

  return { language: parsed.data?.language === undefined ? start : parsed.data.language };
}
