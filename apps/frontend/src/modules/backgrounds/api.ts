import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type BackgroundListItem = ApiData<"listBackgroundCatalog">["data"][number];
export type BackgroundCatalogFilter = Partial<
  Omit<NonNullable<operations["listBackgroundCatalog"]["parameters"]["query"]>, "cursor" | "limit">
>;
export type BackgroundDetail = ApiData<"getCatalogBackground">;
type Paging = { limit: number; cursor?: string };

/** What the campaign may use: global backgrounds for its ruleset and its own ones (players: the released ones). */
export function listBackgroundCatalog(campaignId: string, query: BackgroundCatalogFilter & Paging) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/catalog/backgrounds", { params: { path: { campaignId }, query } }));
}

/** The campaign's own backgrounds, for the archived ones (the catalog leaves them out). */
export function listCampaignBackgrounds(campaignId: string, query: Omit<BackgroundCatalogFilter, "scope"> & Paging) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/backgrounds", { params: { path: { campaignId }, query } }));
}

export function getCatalogBackground(campaignId: string, backgroundId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/catalog/backgrounds/{backgroundId}", { params: { path: { campaignId, backgroundId } } }),
  );
}

/** Releases a custom background to all players, or withdraws the release. */
export function setBackgroundReleased(
  campaignId: string,
  background: { id: string; version: number; assetVersion: number },
  released: boolean,
) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/backgrounds/{backgroundId}", {
      params: { path: { campaignId, backgroundId: background.id } },
      body: { releasedToPlayers: released, expectedVersion: background.version, expectedAssetVersion: background.assetVersion } as never,
    }),
  );
}

/** Archives a custom background; it can be restored. */
export function archiveBackground(campaignId: string, backgroundId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/backgrounds/{backgroundId}", {
      params: { path: { campaignId, backgroundId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restoreBackground(campaignId: string, backgroundId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/backgrounds/{backgroundId}/restore", {
      params: { path: { campaignId, backgroundId } },
      body: { expectedAssetVersion },
    }),
  );
}

/** Copies a background of the catalog into a custom draft of the campaign. */
export function forkBackground(campaignId: string, backgroundId: string) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/catalog/backgrounds/{backgroundId}/fork", {
      params: { path: { campaignId, backgroundId } },
      body: {},
    }),
  );
}

type BodyOf<Operation extends keyof operations> = NonNullable<operations[Operation]["requestBody"]>["content"]["application/json"];
export type CreateBackgroundBody = BodyOf<"createCampaignBackground">;
export type UpdateBackgroundBody = BodyOf<"updateCampaignBackground">;

/** The full view of a background (the editor's source). */
export type FullBackground = Extract<Awaited<ReturnType<typeof getBackground>>, { view: "FULL" }>;

/** One of the campaign's own backgrounds, in the full view (drafts and archived ones included). */
export function getBackground(campaignId: string, backgroundId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/backgrounds/{backgroundId}", { params: { path: { campaignId, backgroundId } } }),
  );
}

// The generated bodies hold JSON values (static binding values), which openapi-fetch widens
// differently than `operations` does; the shape is the same.
export function createBackground(campaignId: string, body: CreateBackgroundBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/backgrounds", { params: { path: { campaignId } }, body: body as never }));
}

/** Sends both versions of the last answer: the background's and its asset's. */
export function updateBackground(campaignId: string, backgroundId: string, body: UpdateBackgroundBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/backgrounds/{backgroundId}", {
      params: { path: { campaignId, backgroundId } },
      body: body as never,
    }),
  );
}
