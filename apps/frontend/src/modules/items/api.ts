import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type ItemListItem = ApiData<"listItemCatalog">["data"][number];
export type ItemCategory = ItemListItem["category"];
export type ItemRarity = NonNullable<ItemListItem["rarity"]>;
export type ItemCatalogFilter = Partial<
  Omit<NonNullable<operations["listItemCatalog"]["parameters"]["query"]>, "cursor" | "limit">
>;
type Paging = { limit: number; cursor?: string };

/** What the campaign may use: global items for its ruleset and its own ones (players: the released ones). */
export function listItemCatalog(campaignId: string, query: ItemCatalogFilter & Paging) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/catalog/items", { params: { path: { campaignId }, query } }));
}

/** The campaign's own items, for the archived ones (the catalog leaves them out). */
export function listCampaignItems(campaignId: string, query: Omit<ItemCatalogFilter, "scope"> & Paging) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/items", { params: { path: { campaignId }, query } }));
}

export function getCatalogItem(campaignId: string, itemId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/catalog/items/{itemId}", { params: { path: { campaignId, itemId } } }),
  );
}

/** A feature of the catalog (granted features name their parameters there). */
export function getCatalogFeature(campaignId: string, featureId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/catalog/features/{featureId}", { params: { path: { campaignId, featureId } } }),
  );
}

/** Releases a custom item to all players, or withdraws the release. */
export function setItemReleased(campaignId: string, item: { id: string; version: number; assetVersion: number }, released: boolean) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/items/{itemId}", {
      params: { path: { campaignId, itemId: item.id } },
      body: { releasedToPlayers: released, expectedVersion: item.version, expectedAssetVersion: item.assetVersion },
    }),
  );
}

/** Archives a custom item; it can be restored. */
export function archiveItem(campaignId: string, itemId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/items/{itemId}", {
      params: { path: { campaignId, itemId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restoreItem(campaignId: string, itemId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/items/{itemId}/restore", {
      params: { path: { campaignId, itemId } },
      body: { expectedAssetVersion },
    }),
  );
}

/** Copies an item of the catalog into a custom draft of the campaign. */
export function forkItem(campaignId: string, itemId: string) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/catalog/items/{itemId}/fork", {
      params: { path: { campaignId, itemId } },
      body: {},
    }),
  );
}

type BodyOf<Operation extends keyof operations> = NonNullable<
  operations[Operation]["requestBody"]
>["content"]["application/json"];
export type CreateItemBody = BodyOf<"createCampaignItem">;
export type UpdateItemBody = BodyOf<"updateCampaignItem">;

/** The full view of an item, as the client hands it out (see the note on the bodies below). */
export type FullItem = Extract<Awaited<ReturnType<typeof getItem>>, { view: "FULL" }>;

/** One of the campaign's own items, in the full view (the editor's source). */
export function getItem(campaignId: string, itemId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/items/{itemId}", { params: { path: { campaignId, itemId } } }));
}

// The generated body types hold recursive JSON values (feature bindings' `staticValue`), which
// openapi-fetch widens differently than `operations` does; the shape is the same, so the bodies
// are passed as they are.
export function createItem(campaignId: string, body: CreateItemBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/items", { params: { path: { campaignId } }, body: body as never }));
}

/** Sends both versions of the last answer: the item's and its asset's. */
export function updateItem(campaignId: string, itemId: string, body: UpdateItemBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/items/{itemId}", { params: { path: { campaignId, itemId } }, body: body as never }),
  );
}
