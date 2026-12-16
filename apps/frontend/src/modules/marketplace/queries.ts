import { infiniteQueryOptions, queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey, globalKey, meKey } from "@/core/api/queryClient";

import { getMarketplacePackage, listCampaignImages, listMarketplacePackages, listOwnPackages, type MarketplaceFilter, previewSelection } from "./api";

const PAGE_SIZE = 24;

/** Pages of the packages others may adopt; realtime `marketplace` reloads them. */
export function marketplacePackagesQuery(filter: MarketplaceFilter) {
  return infiniteQueryOptions({
    queryKey: globalKey("marketplace", "packages", filter),
    queryFn: ({ pageParam }) => listMarketplacePackages({ ...filter, limit: PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) }),
    initialPageParam: "",
    getNextPageParam: (page) => page.pageInfo.nextCursor ?? undefined,
    ...cachePolicy("list"),
  });
}

export function marketplacePackageQuery(packageId: string) {
  return queryOptions({
    queryKey: globalKey("marketplace", "package", packageId),
    queryFn: () => getMarketplacePackage(packageId),
    ...cachePolicy("content"),
  });
}

/** The account's packages; realtime `marketplace` (built, decided) reloads them. */
export const ownPackagesQuery = queryOptions({
  queryKey: meKey("marketplace", "packages"),
  queryFn: listOwnPackages,
  ...cachePolicy("private"),
});

/** What a content package of the chosen content would hold; nothing is asked before something is chosen. */
export function packageSelectionQuery(campaignId: string, assetIds: readonly string[]) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "marketplace", "selection", [...assetIds].sort()),
    queryFn: () => previewSelection(campaignId, [...assetIds]),
    enabled: assetIds.length > 0,
    ...cachePolicy("live"),
  });
}

/** Pictures of the campaign a cover is chosen from; below `media`, so a finished variant reloads them. */
export function campaignImagesQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "media", "images"),
    queryFn: () => listCampaignImages(campaignId),
    ...cachePolicy("list"),
  });
}
