import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { type AssetCover, listAssetCovers, listAssetMedia, type MediaVariant, type PictureRole } from "./api";
import { loadMediaLink } from "./linkLoader";

/** The link of a file for `<img src>` and the like; kept until shortly before it expires. */
export function mediaLinkQuery(campaignId: string, mediaId: string, variant?: MediaVariant) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "media", mediaId, "link", variant ?? "original"),
    queryFn: () => loadMediaLink(campaignId, mediaId, variant),
    ...cachePolicy("signedUrl"),
  });
}

/** One cache entry per role, so a cover never stands in for a map. */
const PICTURE_KEYS: Record<PictureRole, string> = { COVER: "covers", MAP: "maps", BATTLEMAP: "battlemaps" };

/** The cover pictures of a list page's assets (one request for the whole page). */
export function assetCoversQuery(campaignId: string, assetIds: readonly string[], role: PictureRole = "COVER") {
  const ids = [...new Set(assetIds)].sort();
  return queryOptions({
    queryKey: campaignKey(campaignId, "media", PICTURE_KEYS[role], ...ids),
    queryFn: async () =>
      ids.length === 0
        ? new Map<string, AssetCover>()
        : new Map((await listAssetCovers(campaignId, ids, role)).data.map((cover) => [cover.assetId, cover])),
    ...cachePolicy("list"),
  });
}

/** What is attached to one asset (the editor's picture section). */
export function assetMediaQuery(campaignId: string, assetId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "media", "asset", assetId),
    queryFn: () => listAssetMedia(campaignId, assetId),
    ...cachePolicy("content"),
  });
}
