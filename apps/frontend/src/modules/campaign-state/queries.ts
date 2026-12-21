import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { listCampaignFlags } from "./api";

/** The campaign's story flags, by name. */
export function campaignFlagsQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "campaign-state", "flags"),
    queryFn: () => listCampaignFlags(campaignId),
    ...cachePolicy("list"),
  });
}
