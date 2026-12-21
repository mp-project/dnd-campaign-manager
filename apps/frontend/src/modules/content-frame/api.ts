import { api, type ApiData, unwrap } from "@/core/api/client";

/** Everything a window around content shows besides its body. */
export type ContentFrame = ApiData<"getContentFrame">;

export function getContentFrame(campaignId: string, assetId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/assets/{assetId}/frame", { params: { path: { campaignId, assetId } } }));
}

/** The factions, quests, encounters and scenes content appears in, in the shape of the modules' lists. */
export function getContentAppearances(campaignId: string, assetId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/assets/{assetId}/appearances", { params: { path: { campaignId, assetId } } }));
}
