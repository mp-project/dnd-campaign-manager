import { useQueryClient } from "@tanstack/vue-query";
import { computed, type MaybeRefOrGetter, toValue } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import type { ContentLanguage } from "@/core/content/language";
import { chooseContentLanguage, chosenContentLanguage } from "@/core/content/languageChoice";

import { contentLanguagesQuery } from "./queries";

/**
 * The language the content of a campaign is shown in: what the person chose (`choose`, only for them),
 * else the campaign's. Content without a translation shows its original. `switchable` while there is
 * content in several languages.
 */
export function useContentLanguage(campaignId: MaybeRefOrGetter<string | null | undefined>) {
  const queryClient = useQueryClient();
  const present = useCampaignQuery(campaignId, contentLanguagesQuery);
  const languages = computed<ContentLanguage[]>(() => present.data.value?.languages ?? []);

  /** Everything of the campaign was loaded in the language before: what shows loads again, the rest is dropped. */
  async function choose(language: ContentLanguage): Promise<void> {
    const id = toValue(campaignId);
    if (!id) return;
    chooseContentLanguage(id, language);
    queryClient.removeQueries({ queryKey: campaignKey(id), type: "inactive" });
    await queryClient.invalidateQueries({ queryKey: campaignKey(id) });
  }

  return {
    languages,
    switchable: computed(() => languages.value.length > 1),
    shown: computed<ContentLanguage | null>(() => {
      const id = toValue(campaignId);
      return (id ? chosenContentLanguage(id) : null) ?? present.data.value?.shown ?? null;
    }),
    choose,
  };
}
