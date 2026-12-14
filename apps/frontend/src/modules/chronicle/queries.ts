import { infiniteQueryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { type ChronicleFilter, listChronicle } from "./api";

const PAGE_SIZE = 50;

/** Pages of the chronicle, newest first; realtime (`chronicle`) reloads them. */
export function chronicleQuery(campaignId: string, filter: ChronicleFilter) {
  return infiniteQueryOptions({
    queryKey: campaignKey(campaignId, "chronicle", filter),
    queryFn: ({ pageParam }) => listChronicle(campaignId, { ...filter, limit: PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) }),
    initialPageParam: "",
    getNextPageParam: (page) => page.pageInfo.nextCursor ?? undefined,
    ...cachePolicy("list"),
  });
}
