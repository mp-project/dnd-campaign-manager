import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getFaction, listFactions } from "./api";

/** Every faction the viewer reads (one answer, filtered here); `archived` the archived ones. */
export function factionsQuery(campaignId: string, archived = false) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "factions", "list", { archived }),
    queryFn: async () => (await listFactions(campaignId, archived ? { archived: true } : {})).data,
    ...cachePolicy("content"),
  });
}

/** One faction with its seat, members and relationships, in the view the viewer gets. */
export function factionQuery(campaignId: string, factionId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "factions", "detail", factionId),
    queryFn: () => getFaction(campaignId, factionId),
    ...cachePolicy("content"),
  });
}
