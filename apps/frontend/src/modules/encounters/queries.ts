import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getEncounter, getFullEncounter, listEncounters } from "./api";

/** Every encounter the viewer reads (one answer, filtered here); `archived` the archived ones. */
export function encountersQuery(campaignId: string, archived = false) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "encounters", "list", { archived }),
    queryFn: async () => (await listEncounters(campaignId, archived ? { archived: true } : {})).data,
    ...cachePolicy("content"),
  });
}

/** The encounters at a place or with a person or monster (players never by monster). */
export function involvedEncountersQuery(campaignId: string, assetId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "encounters", "involved", assetId),
    queryFn: async () => (await listEncounters(campaignId, { involvedAssetId: assetId })).data,
    ...cachePolicy("content"),
  });
}

/** One encounter in the view the viewer gets. */
export function encounterQuery(campaignId: string, encounterId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "encounters", "detail", encounterId),
    queryFn: () => getEncounter(campaignId, encounterId),
    ...cachePolicy("content"),
  });
}

/** One encounter in the full view, for its editor. */
export function editableEncounterQuery(campaignId: string, encounterId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "encounters", "editable", encounterId),
    queryFn: () => getFullEncounter(campaignId, encounterId),
    ...cachePolicy("private"),
  });
}
