import { reactive } from "vue";

import { CONTENT_LANGUAGES, type ContentLanguage } from "@/core/content/language";
import { logger } from "@/core/log";

/**
 * The language a person reads a campaign's content in, in this browser; without a choice the
 * campaign's own language applies. The API client sends it with every request of the campaign.
 */
const keyOf = (campaignId: string) => `questaria.contentLanguage.${campaignId}`;
const choices = reactive(new Map<string, ContentLanguage>());

export function chosenContentLanguage(campaignId: string): ContentLanguage | null {
  const chosen = choices.get(campaignId);
  if (chosen) return chosen;
  try {
    const stored = localStorage.getItem(keyOf(campaignId));
    return CONTENT_LANGUAGES.find((language) => language === stored) ?? null;
  } catch (error) {
    // Storage refused (private mode): content shows in the campaign's language.
    logger.warn("The chosen content language could not be read", { error });
    return null;
  }
}

export function chooseContentLanguage(campaignId: string, language: ContentLanguage): void {
  choices.set(campaignId, language);
  try {
    localStorage.setItem(keyOf(campaignId), language);
  } catch (error) {
    // Storage refused: the choice lasts until the page is reloaded.
    logger.warn("The chosen content language could not be stored", { error });
  }
}
