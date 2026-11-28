import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getCampaignSettings } from "./api";

/** The campaign's settings every member reads (table rules); realtime reloads them. */
export function settingsQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "settings"),
    queryFn: () => getCampaignSettings(campaignId),
    ...cachePolicy("content"),
  });
}
