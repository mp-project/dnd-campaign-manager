import { infiniteQueryOptions, queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { globalKey } from "@/core/api/queryClient";

import { getMarketplacePackage, listMarketplacePackages, type MarketplaceFilter } from "./api";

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
