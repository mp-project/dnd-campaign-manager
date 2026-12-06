import { api, unwrap } from "@/core/api/client";

/**
 * The feature of one asset, with its parameters (what a grant binds), if the campaign may use it:
 * grants name features by their asset, the feature routes by the feature's own id. Null when the
 * feature isn't readable (archived, not released, gone).
 */
export async function getCatalogFeatureOfAsset(campaignId: string, assetId: string) {
  const page = await unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/catalog/features", { params: { path: { campaignId }, query: { assetId, limit: 1 } } }),
  );
  const feature = page.data[0];
  if (!feature) return null;
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/catalog/features/{featureId}", { params: { path: { campaignId, featureId: feature.id } } }),
  );
}
