import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type FeatListItem = ApiData<"listFeatCatalog">["data"][number];
export type FeatCategory = FeatListItem["category"];
export type FeatCatalogFilter = Partial<Omit<NonNullable<operations["listFeatCatalog"]["parameters"]["query"]>, "cursor" | "limit">>;
export type FeatDetail = ApiData<"getCatalogFeat">;
export type PrerequisiteNode = NonNullable<FeatDetail["prerequisites"]>;
type Paging = { limit: number; cursor?: string };

/** What the campaign may use: global feats for its ruleset and its own ones (players: the released ones). */
export function listFeatCatalog(campaignId: string, query: FeatCatalogFilter & Paging) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/catalog/feats", { params: { path: { campaignId }, query } }));
}

/** The campaign's own feats, for the archived ones (the catalog leaves them out). */
export function listCampaignFeats(campaignId: string, query: Omit<FeatCatalogFilter, "scope"> & Paging) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/feats", { params: { path: { campaignId }, query } }));
}

export function getCatalogFeat(campaignId: string, featId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/catalog/feats/{featId}", { params: { path: { campaignId, featId } } }));
}

/** The categories feats of the campaign's ruleset may have (2014: only general feats). */
export function getFeatCategories(campaignId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/catalog/feats/categories", { params: { path: { campaignId } } }));
}

/** Releases a custom feat to all players, or withdraws the release. */
export function setFeatReleased(campaignId: string, feat: { id: string; version: number; assetVersion: number }, released: boolean) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/feats/{featId}", {
      params: { path: { campaignId, featId: feat.id } },
      body: { releasedToPlayers: released, expectedVersion: feat.version, expectedAssetVersion: feat.assetVersion } as never,
    }),
  );
}

/** Archives a custom feat; it can be restored. */
export function archiveFeat(campaignId: string, featId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/feats/{featId}", {
      params: { path: { campaignId, featId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restoreFeat(campaignId: string, featId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/feats/{featId}/restore", {
      params: { path: { campaignId, featId } },
      body: { expectedAssetVersion },
    }),
  );
}

/** Copies a feat of the catalog into a custom draft of the campaign. */
export function forkFeat(campaignId: string, featId: string) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/catalog/feats/{featId}/fork", {
      params: { path: { campaignId, featId } },
      body: {},
    }),
  );
}

type BodyOf<Operation extends keyof operations> = NonNullable<
  operations[Operation]["requestBody"]
>["content"]["application/json"];
export type CreateFeatBody = BodyOf<"createCampaignFeat">;
export type UpdateFeatBody = BodyOf<"updateCampaignFeat">;

/** The full view of a feat (the editor's source). */
export type FullFeat = Extract<Awaited<ReturnType<typeof getFeat>>, { view: "FULL" }>;

/** One of the campaign's own feats, in the full view (drafts and archived ones included). */
export function getFeat(campaignId: string, featId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/feats/{featId}", { params: { path: { campaignId, featId } } }));
}

// The generated bodies hold recursive values (the prerequisite tree, static binding values), which
// openapi-fetch widens differently than `operations` does; the shape is the same.
export function createFeat(campaignId: string, body: CreateFeatBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/feats", { params: { path: { campaignId } }, body: body as never }));
}

/** Sends both versions of the last answer: the feat's and its asset's. */
export function updateFeat(campaignId: string, featId: string, body: UpdateFeatBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/feats/{featId}", { params: { path: { campaignId, featId } }, body: body as never }),
  );
}
