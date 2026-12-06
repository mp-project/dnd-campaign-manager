import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getCatalogFeature, getCatalogFeatureOfAsset } from "./api";

/** The feature a grant names (by its asset), for the parameters the grant binds. */
export function grantedFeatureQuery(campaignId: string, assetId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "features", "of-asset", assetId),
    queryFn: () => getCatalogFeatureOfAsset(campaignId, assetId),
    ...cachePolicy("content"),
  });
}

/** One feature of the catalog, for its dialog. */
export function featureQuery(campaignId: string, featureId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "features", "detail", featureId),
    queryFn: () => getCatalogFeature(campaignId, featureId),
    ...cachePolicy("content"),
  });
}
