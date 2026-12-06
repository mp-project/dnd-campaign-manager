import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getCatalogFeatureOfAsset } from "./api";

/** The feature a grant names (by its asset), for the parameters the grant binds. */
export function grantedFeatureQuery(campaignId: string, assetId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "features", "of-asset", assetId),
    queryFn: () => getCatalogFeatureOfAsset(campaignId, assetId),
    ...cachePolicy("content"),
  });
}
