import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getCampaignFeature, getCatalogFeature, getCatalogFeatureOfAsset, listCatalogFeaturesOfAssets } from "./api";

/** The feature a grant names (by its asset), for the parameters the grant binds. */
export function grantedFeatureQuery(campaignId: string, assetId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "features", "of-asset", assetId),
    queryFn: () => getCatalogFeatureOfAsset(campaignId, assetId),
    ...cachePolicy("content"),
  });
}

/** The features of these assets with kind and summary, for lists of what a character can do. */
export function featuresOfAssetsQuery(campaignId: string, assetIds: readonly string[]) {
  const ids = [...new Set(assetIds)].sort();
  return queryOptions({
    queryKey: campaignKey(campaignId, "features", "of-assets", ids.join(",")),
    queryFn: () => listCatalogFeaturesOfAssets(campaignId, ids),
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

/** One of the campaign's own features, for its editor (full view with both versions). */
export function editableFeatureQuery(campaignId: string, featureId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "features", "editable", featureId),
    queryFn: () => getCampaignFeature(campaignId, featureId),
    ...cachePolicy("private"),
  });
}
