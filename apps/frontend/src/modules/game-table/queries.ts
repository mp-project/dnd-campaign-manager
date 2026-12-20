import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getGameTable } from "./api";

/** The campaign's game table: the running session, the current scene, the playthrough, who is where. */
export function gameTableQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "game-table", "table"),
    queryFn: () => getGameTable(campaignId),
    ...cachePolicy("live"),
  });
}
