import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";
import type { ContentLanguage } from "@/core/content/language";

import { getFullMonster, getMonster, listMonsters } from "./api";

/** Every monster the viewer reads (one answer, filtered here); `archived` the archived ones. */
export function monstersQuery(campaignId: string, query: { archived?: boolean; language?: ContentLanguage[] } = {}) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "monsters", "list", query),
    queryFn: async () => (await listMonsters(campaignId, { ...(query.archived ? { archived: true } : {}), ...(query.language ? { language: query.language } : {}) })).data,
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

/** One monster in the full view, for its editor. */
export function editableMonsterQuery(campaignId: string, monsterId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "monsters", "editable", monsterId),
    queryFn: () => getFullMonster(campaignId, monsterId),
    ...cachePolicy("private"),
  });
}
