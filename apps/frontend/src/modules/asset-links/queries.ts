import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getAssetUsages } from "./api";

/** Links and usages of one asset; reloaded after every change of its links. */
export function usagesQuery(campaignId: string, assetId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "asset-usages", assetId),
    queryFn: () => getAssetUsages(campaignId, assetId),
    ...cachePolicy("content"),
  });
}
