import type { ApiData } from "@/core/api/client";

/** The language the texts of a piece of content are in; the backend's `core/content/language.ts`. */
export type ContentLanguage = NonNullable<ApiData<"getAssetLicense">["language"]>;

export const CONTENT_LANGUAGES: readonly ContentLanguage[] = ["de", "en"];
