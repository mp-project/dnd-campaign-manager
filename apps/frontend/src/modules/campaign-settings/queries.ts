import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getCampaignSettings, listContentLanguages } from "./api";

/** The campaign's settings every member reads (table rules); realtime reloads them. */
export function settingsQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "settings"),
    queryFn: () => getCampaignSettings(campaignId),
    ...cachePolicy("content"),
  });
}

/** The languages of the content the viewer reads in the campaign; stating one reloads them, as does any visit later on. */
export function contentLanguagesQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "content-languages"),
    queryFn: () => listContentLanguages(campaignId),
    ...cachePolicy("list"),
  });
}
