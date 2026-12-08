import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getMonster, listMonsters } from "./api";

/** Every monster the viewer reads (one answer, filtered here); `archived` the archived ones. */
export function monstersQuery(campaignId: string, archived = false) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "monsters", "list", { archived }),
    queryFn: async () => (await listMonsters(campaignId, archived ? { archived: true } : {})).data,
    ...cachePolicy("content"),
  });
}

/** One monster with its stat block, in the view the viewer gets. */
export function monsterQuery(campaignId: string, monsterId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "monsters", "detail", monsterId),
    queryFn: () => getMonster(campaignId, monsterId),
    ...cachePolicy("content"),
  });
}
