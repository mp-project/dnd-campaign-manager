import { computed, type MaybeRefOrGetter, toValue } from "vue";

import { useMe } from "@/core/auth/session";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import type { ContentLanguage } from "@/core/content/language";

import { chooseLanguage, languageChoice, type LanguageChoice } from "./languageChoice";
import { contentLanguagesQuery, settingsQuery } from "./queries";

/**
 * The language content lists and pickers of a campaign show (null: every language): what the person
 * chose with `ContentLanguageSwitch`, else the campaign's setting (`contentFilter.language`). A
 * language none of the campaign's content is in narrows nothing, so no list is empty because of it.
 * `switchable` while there is content in several languages; `ready` once all of it is known, or
 * can't be read.
 */
export function useContentLanguage(campaignId: MaybeRefOrGetter<string | null | undefined>) {
  const me = useMe();
  const settings = useCampaignQuery(campaignId, settingsQuery);
  const present = useCampaignQuery(campaignId, contentLanguagesQuery);
  const languages = computed<ContentLanguage[]>(() => present.data.value?.languages ?? []);
  const switchable = computed(() => languages.value.length > 1);

  const choice = computed<LanguageChoice>(() => {
    const account = me.data.value?.id;
    const campaign = toValue(campaignId);
    const own = account && campaign ? languageChoice(account, campaign) : null;
    const wanted = own ?? settings.data.value?.contentFilter.language ?? "all";
    return wanted !== "all" && languages.value.includes(wanted) ? wanted : "all";
  });

  return {
    languages,
    switchable,
    choice,
    language: computed<ContentLanguage | null>(() => (choice.value === "all" || !switchable.value ? null : choice.value)),
    ready: computed(() => !settings.isPending.value && !present.isPending.value),
    choose: (next: LanguageChoice) => {
      const account = me.data.value?.id;
      const campaign = toValue(campaignId);
      if (account && campaign) chooseLanguage(account, campaign, next);
    },
  };
}

/**
 * The language a content list is narrowed to: `query` is its part of the request, sent once `ready`;
 * `narrowed` while content in another language is left out.
 */
export function useLanguageFilter(campaignId: MaybeRefOrGetter<string | null | undefined>) {
  const { language, ready } = useContentLanguage(campaignId);

  return {
    ready,
    narrowed: computed(() => language.value !== null),
    query: computed<{ language?: ContentLanguage[] }>(() => (language.value ? { language: [language.value] } : {})),
  };
}
