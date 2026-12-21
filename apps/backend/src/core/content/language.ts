import { z } from "zod";

/** Languages content may be written in, the ones the app ships (`@dnd/i18n`). */
export const ContentLanguageSchema = z.enum(["de", "en"]);

export type ContentLanguage = z.infer<typeof ContentLanguageSchema>;
