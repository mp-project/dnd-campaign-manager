import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type FactionListItem = ApiData<"listFactions">["data"][number];
type Faction = ApiData<"getFaction">;
export type FactionType = FactionListItem["type"];
export type FactionState = Extract<FactionListItem, { view: "FULL" }>["state"];
export type FactionRelationshipKind = Faction["relationships"][number]["kind"];

type ListQuery = NonNullable<operations["listFactions"]["parameters"]["query"]>;

/** Every faction the viewer reads in one answer (`archived`: the archived ones instead, `memberAssetId`: a person's). */
export function listFactions(campaignId: string, query: ListQuery = {}) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/factions", { params: { path: { campaignId }, query } }));
}

export function getFaction(campaignId: string, factionId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/factions/{factionId}", { params: { path: { campaignId, factionId } } }),
  );
}

/** Archives a faction; it can be restored. */
export function archiveFaction(campaignId: string, factionId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/factions/{factionId}", {
      params: { path: { campaignId, factionId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restoreFaction(campaignId: string, factionId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/factions/{factionId}/restore", {
      params: { path: { campaignId, factionId } },
      body: { expectedAssetVersion },
    }),
  );
}
