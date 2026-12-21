import { shallowRef } from "vue";

import type { ContentLanguage } from "@/core/content/language";

import type { TranslatableAssetType } from "./api";

/**
 * What the translation file dialog (`TranslationFileDialog`) is opened for: one piece of content
 * (`asset`), the content of one kind (`assetType`) or everything the campaign holds.
 */
export type TranslationFileRequest = {
  campaignId: string;
  mode: "export" | "import";
  language?: ContentLanguage;
  assetType?: TranslatableAssetType;
  asset?: { id: string; assetType: TranslatableAssetType; title: string };
};

export const translationFileRequest = shallowRef<TranslationFileRequest | null>(null);

export function openTranslationFile(request: TranslationFileRequest): void {
  translationFileRequest.value = request;
}
