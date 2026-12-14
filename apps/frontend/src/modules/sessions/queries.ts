import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getFullSession, getSession, listSessions } from "./api";

/** Every session the viewer reads; `archived` the archived ones. */
export function sessionsQuery(campaignId: string, archived = false) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "sessions", "list", { archived }),
    queryFn: async () => (await listSessions(campaignId, archived ? { archived: true } : {})).data,
    ...cachePolicy("content"),
  });
}

/** One session in the view the viewer gets. */
export function sessionQuery(campaignId: string, sessionId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "sessions", "detail", sessionId),
    queryFn: () => getSession(campaignId, sessionId),
    ...cachePolicy("content"),
  });
}

/** One session in the full view, for its editor. */
export function editableSessionQuery(campaignId: string, sessionId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "sessions", "editable", sessionId),
    queryFn: () => getFullSession(campaignId, sessionId),
    ...cachePolicy("private"),
  });
}
