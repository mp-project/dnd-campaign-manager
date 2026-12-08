import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { type ContentShare, listAllContentShares } from "./api";

/** The campaign's shares by the asset they reveal (one per asset), for the lists of story content. */
export function contentSharesQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "content-shares", "all"),
    queryFn: async () => new Map<string, ContentShare>((await listAllContentShares(campaignId)).map((share) => [share.assetId, share])),
    ...cachePolicy("private"),
  });
}
