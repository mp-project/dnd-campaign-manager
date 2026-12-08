import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getNpc, listNpcs } from "./api";

/** Every person the viewer reads (one answer, filtered here); `archived` the archived ones. */
export function npcsQuery(campaignId: string, archived = false) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "npcs", "list", { archived }),
    queryFn: async () => (await listNpcs(campaignId, archived ? { archived: true } : {})).data,
    ...cachePolicy("content"),
  });
}

/** One person with what it names and its relationships, in the view the viewer gets. */
export function npcQuery(campaignId: string, npcId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "npcs", "detail", npcId),
    queryFn: () => getNpc(campaignId, npcId),
    ...cachePolicy("content"),
  });
}
