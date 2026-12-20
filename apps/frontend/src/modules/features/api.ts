import { api, type ApiData, unwrap, originalApi } from "@/core/api/client";
import type { operations, paths } from "@/core/api/generated/schema";

/** Asset ids the server takes at once; kept low so the address stays short. */
const ASSETS_PER_REQUEST = 50;

/**
 * The feature of one asset, with its parameters (what a grant binds), if the campaign may use it:
 * grants name features by their asset, the feature routes by the feature's own id. Null when the
 * feature isn't readable (archived, not released, gone).
 */
export async function getCatalogFeatureOfAsset(campaignId: string, assetId: string) {
  const page = await unwrap(api.GET("/api/v1/campaigns/{campaignId}/catalog/features", { params: { path: { campaignId }, query: { assetId: [assetId], limit: 1 } } }));
  const feature = page.data[0];
  return feature ? getCatalogFeature(campaignId, feature.id) : null;
}

/** The features of these assets the viewer may read, as the list shows them (name, kind, summary). */
export async function listCatalogFeaturesOfAssets(campaignId: string, assetIds: readonly string[]) {
  const pages = await Promise.all(
    Array.from({ length: Math.ceil(assetIds.length / ASSETS_PER_REQUEST) }, (_, index) =>
      unwrap(
        api.GET("/api/v1/campaigns/{campaignId}/catalog/features", {
          params: {
            path: { campaignId },
            query: { assetId: assetIds.slice(index * ASSETS_PER_REQUEST, (index + 1) * ASSETS_PER_REQUEST), limit: ASSETS_PER_REQUEST },
          },
        }),
      ),
    ),
  );
  return pages.flatMap((page) => page.data);
}
export type FeatureListItem = Awaited<ReturnType<typeof listCatalogFeaturesOfAssets>>[number];

/** One feature of the campaign's catalog, in the view the viewer gets. */
export function getCatalogFeature(campaignId: string, featureId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/catalog/features/{featureId}", { params: { path: { campaignId, featureId } } }));
}

type CreateBody = NonNullable<paths["/api/v1/campaigns/{campaignId}/features"]["post"]["requestBody"]>["content"]["application/json"];

/** What the short editor sends; everything else of a feature takes the server's defaults. */
export type CreateFeatureBody = Pick<CreateBody, "name" | "featureType" | "summary" | "description">;

/** Creates an own feature of the campaign (the short editor: name, type, summary, text). */
export function createCampaignFeature(campaignId: string, body: CreateFeatureBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/features", { params: { path: { campaignId } }, body: { name: body.name, featureType: body.featureType, summary: body.summary, description: body.description } }));
}

/** A feature of the campaign in the full view, for its editor (with both versions). */
export type FullFeature = Extract<ApiData<"getCampaignFeature">, { view: "FULL" }>;
export type UpdateFeatureBody = NonNullable<operations["updateCampaignFeature"]["requestBody"]>["content"]["application/json"];

/** One of the campaign's own features as its editor needs it. */
export function getCampaignFeature(campaignId: string, featureId: string) {
  return unwrap(originalApi.GET("/api/v1/campaigns/{campaignId}/features/{featureId}", { params: { path: { campaignId, featureId } } }));
}

/** Changes the sent fields of one of the campaign's own features; both versions from the last answer. */
export function updateCampaignFeature(campaignId: string, featureId: string, body: UpdateFeatureBody) {
  return unwrap(api.PATCH("/api/v1/campaigns/{campaignId}/features/{featureId}", { params: { path: { campaignId, featureId } }, body: body as never }));
}
