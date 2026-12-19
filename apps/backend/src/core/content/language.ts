import { z } from "zod";

import { enumListQueryDto } from "#core/http/dto";

/** Languages content may be written in, the ones the app ships (`@dnd/i18n`). */
export const ContentLanguageSchema = z.enum(["de", "en"]);

export type ContentLanguage = z.infer<typeof ContentLanguageSchema>;

/** List and search filter: content in any of these languages, and content that names none. */
export const contentLanguageQueryDto = enumListQueryDto(ContentLanguageSchema).optional();
