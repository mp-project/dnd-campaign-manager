import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getFaction, getFullFaction, listFactions, listMemberships, listRelationshipLinks } from "./api";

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

/** A person's factions with its membership in each (`membership`). */
export function factionsOfPersonQuery(campaignId: string, personAssetId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "factions", "of-person", personAssetId),
    queryFn: async () => (await listFactions(campaignId, { memberAssetId: personAssetId })).data,
    ...cachePolicy("content"),
  });
}

/** One faction in the full view, for its editor. */
export function editableFactionQuery(campaignId: string, factionId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "factions", "editable", factionId),
    queryFn: () => getFullFaction(campaignId, factionId),
    ...cachePolicy("private"),
  });
}

/** The memberships of a faction or a person with their link versions, for the editors. */
export function membershipsQuery(campaignId: string, assetId: string, side: "faction" | "person") {
  return queryOptions({
    queryKey: campaignKey(campaignId, "factions", "memberships", side, assetId),
    queryFn: () => listMemberships(campaignId, assetId, side),
    ...cachePolicy("private"),
  });
}

/** A faction's relationships with their link versions, for its editor. */
export function relationshipLinksQuery(campaignId: string, factionAssetId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "factions", "relationships", factionAssetId),
    queryFn: () => listRelationshipLinks(campaignId, factionAssetId),
    ...cachePolicy("private"),
  });
}
