import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getFullQuest, getQuest, listQuests } from "./api";

/** Every quest the viewer reads (one answer, filtered here); `archived` the archived ones. */
export function questsQuery(campaignId: string, archived = false) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "quests", "list", { archived }),
    queryFn: async () => (await listQuests(campaignId, archived ? { archived: true } : {})).data,
    ...cachePolicy("content"),
  });
}

/** One quest in the view the viewer gets. */
export function questQuery(campaignId: string, questId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "quests", "detail", questId),
    queryFn: () => getQuest(campaignId, questId),
    ...cachePolicy("content"),
  });
}

/** One quest in the full view, for its editor. */
export function editableQuestQuery(campaignId: string, questId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "quests", "editable", questId),
    queryFn: () => getFullQuest(campaignId, questId),
    ...cachePolicy("private"),
  });
}
