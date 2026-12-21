import { infiniteQueryOptions, queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey, meKey } from "@/core/api/queryClient";

import { getVersion, listHistory, listMyRecentContent } from "./api";

/** Content the account changed lately across its campaigns (dashboard). */
export const myRecentContentQuery = queryOptions({
  queryKey: meKey("recent-content"),
  queryFn: async () => (await listMyRecentContent()).data,
  ...cachePolicy("private"),
});

/**
 * The history of a piece of content (its asset with every row belonging to it), page by page.
 * Below `campaignKey(…, "history")`; whatever else of the campaign is invalidated reloads it too
 * (`FollowingQueryClient` in the query client), so it follows saves, pictures, links and realtime.
 */
export function historyQuery(campaignId: string, entityType: string, entityId: string) {
  return infiniteQueryOptions({
    queryKey: campaignKey(campaignId, "history", entityType, entityId),
    queryFn: ({ pageParam }) => listHistory(entityType, entityId, pageParam ?? undefined),
    initialPageParam: null as number | null,
    getNextPageParam: (page) => page.nextBefore,
    ...cachePolicy("private"),
  });
}

/** One row at a version, for "Stand ansehen". */
export function versionQuery(campaignId: string, entityType: string, entityId: string, version: number) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "history", entityType, entityId, "version", version),
    queryFn: () => getVersion(entityType, entityId, version),
    ...cachePolicy("private"),
  });
}
