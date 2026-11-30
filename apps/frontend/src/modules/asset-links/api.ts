import { api, type ApiData, unwrap } from "@/core/api/client";

export type AssetUsages = ApiData<"getAssetUsages">;
export type AssetUsage = AssetUsages["outgoing"][number];

/** Where the asset is used and what it links to, as the viewer may see it. */
export function getAssetUsages(campaignId: string, assetId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/assets/{assetId}/usages", { params: { path: { campaignId, assetId } } }),
  );
}

/** Links the asset to another one ("related to"); the target must be readable by the actor. */
export function linkAssets(campaignId: string, assetId: string, targetAssetId: string) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/assets/{assetId}/links", {
      params: { path: { campaignId, assetId } },
      body: { targetAssetId, relationType: "RELATED_TO" },
    }),
  );
}

export function unlinkAssets(campaignId: string, assetId: string, linkId: string) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/assets/{assetId}/links/{linkId}", {
      params: { path: { campaignId, assetId, linkId } },
    }),
  );
}
