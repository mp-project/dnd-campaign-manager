import { reactive } from "vue";

import { CONTENT_LANGUAGES, type ContentLanguage } from "@/core/content/language";
import { logger } from "@/core/log";

/** A person's own choice for a campaign's lists and pickers; `all` shows every language. */
export type LanguageChoice = ContentLanguage | "all";

const keyOf = (accountId: string, campaignId: string) => `questaria.contentLanguage.${accountId}.${campaignId}`;
const choices = reactive(new Map<string, LanguageChoice | null>());

const isChoice = (value: unknown): value is LanguageChoice =>
  value === "all" || CONTENT_LANGUAGES.some((language) => language === value);

function read(key: string): LanguageChoice | null {
  try {
    const stored = localStorage.getItem(key);
    return isChoice(stored) ? stored : null;
  } catch (error) {
    // Storage refused (private mode): the lists start with the campaign's language.
    logger.warn("The chosen content language could not be read", { error });
    return null;
  }
}

/** What the account chose for the campaign in this browser; null while it chose nothing. */
export function languageChoice(accountId: string, campaignId: string): LanguageChoice | null {
  const key = keyOf(accountId, campaignId);
  return choices.has(key) ? (choices.get(key) ?? null) : read(key);
}

/** Keeps the choice for this account, campaign and browser; every list and picker follows at once. */
export function chooseLanguage(accountId: string, campaignId: string, choice: LanguageChoice): void {
  const key = keyOf(accountId, campaignId);
  choices.set(key, choice);
  try {
    localStorage.setItem(key, choice);
  } catch (error) {
    // Storage refused: the choice lasts until the page is reloaded.
    logger.warn("The chosen content language could not be stored", { error });
  }
}
