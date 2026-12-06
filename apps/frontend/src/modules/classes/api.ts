import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type ClassListItem = ApiData<"listClassCatalog">["data"][number];
export type ClassCatalogFilter = Partial<Omit<NonNullable<operations["listClassCatalog"]["parameters"]["query"]>, "cursor" | "limit">>;
export type ClassDetail = ApiData<"getCatalogClass">;
export type HitDie = ClassListItem["hitDie"];
export type CastingType = ClassListItem["spellcastingType"];
type Paging = { limit: number; cursor?: string };

/** What the campaign may use: global classes for its ruleset and its own ones (players: the released ones). */
export function listClassCatalog(campaignId: string, query: ClassCatalogFilter & Paging) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/catalog/classes", { params: { path: { campaignId }, query } }));
}

/** The campaign's own classes, for the archived ones (the catalog leaves them out). */
export function listCampaignClasses(campaignId: string, query: Omit<ClassCatalogFilter, "scope"> & Paging) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/classes", { params: { path: { campaignId }, query } }));
}

export function getCatalogClass(campaignId: string, classId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/catalog/classes/{classId}", { params: { path: { campaignId, classId } } }));
}

/** The subclasses of a class the viewer may read, with the level they are chosen at. */
export function listClassSubclasses(campaignId: string, classId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/catalog/classes/{classId}/subclasses", { params: { path: { campaignId, classId } } }),
  );
}

/** Releases a custom class to all players, or withdraws the release. */
export function setClassReleased(campaignId: string, item: { id: string; version: number; assetVersion: number }, released: boolean) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/classes/{classId}", {
      params: { path: { campaignId, classId: item.id } },
      body: { releasedToPlayers: released, expectedVersion: item.version, expectedAssetVersion: item.assetVersion } as never,
    }),
  );
}

/** Archives a custom class; it can be restored. */
export function archiveClass(campaignId: string, classId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/classes/{classId}", {
      params: { path: { campaignId, classId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restoreClass(campaignId: string, classId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/classes/{classId}/restore", {
      params: { path: { campaignId, classId } },
      body: { expectedAssetVersion },
    }),
  );
}

/** Copies a class of the catalog with its subclasses into a custom draft of the campaign. */
export function forkClass(campaignId: string, classId: string) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/catalog/classes/{classId}/fork", {
      params: { path: { campaignId, classId } },
      body: {},
    }),
  );
}

export type FullClass = Extract<ApiData<"getCampaignClass">, { view: "FULL" }>;
export type CreateClassBody = NonNullable<operations["createCampaignClass"]["requestBody"]>["content"]["application/json"];
export type UpdateClassBody = NonNullable<operations["updateCampaignClass"]["requestBody"]>["content"]["application/json"];

/** One of the campaign's own classes, as its editor starts from it. */
export function getCampaignClass(campaignId: string, classId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/classes/{classId}", { params: { path: { campaignId, classId } } }));
}

export function createClass(campaignId: string, body: CreateClassBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/classes", { params: { path: { campaignId } }, body: body as never }));
}

/** Only the sent fields change; both versions come from the class the editor started from. */
export function updateClass(campaignId: string, classId: string, body: UpdateClassBody) {
  return unwrap(api.PATCH("/api/v1/campaigns/{campaignId}/classes/{classId}", { params: { path: { campaignId, classId } }, body: body as never }));
}
