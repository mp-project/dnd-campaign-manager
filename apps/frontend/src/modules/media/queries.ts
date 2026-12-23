import { type QueryClient, queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey, meKey } from "@/core/api/queryClient";

import {
  type AssetCover,
  type AssetPicture,
  getCampaignPicture,
  listAssetCovers,
  listAssetPictures,
  listAssetMedia,
  listMyCampaignPictures,
  type MediaLink,
  type MediaVariant,
  type PictureRole,
} from "./api";

/** Without a link: ask again soon, a picture may become ready meanwhile. */
const NO_LINK_SECONDS = 60;
/** Without any picture: nothing to renew; choosing one reloads the list anyway. */
const NO_PICTURES_SECONDS = 3600;

/**
 * The pictures of the account's active campaigns, by campaign id (dashboard cards); kept until the
 * first of their links is about to end.
 */
export const myCampaignPicturesQuery = queryOptions({
  queryKey: meKey("campaign-pictures"),
  queryFn: async () => {
    const { data } = await listMyCampaignPictures();
    return {
      links: new Map<string, MediaLink>(data.map((entry) => [entry.campaignId, entry.link])),
      expiresInSeconds: Math.min(NO_PICTURES_SECONDS, ...data.map((entry) => entry.link.expiresInSeconds)),
    };
  },
  ...cachePolicy("signedUrl"),
});

/** The campaign's picture (overview banner, settings); `mediaId` only for game master and editors. */
export function campaignPictureQuery(campaignId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "media", "picture"),
    queryFn: async () => {
      const picture = await getCampaignPicture(campaignId);
      return { ...picture, expiresInSeconds: picture.link?.expiresInSeconds ?? NO_LINK_SECONDS };
    },
    ...cachePolicy("signedUrl"),
  });
}
import { loadMediaLink } from "./linkLoader";

/** The link of a file for `<img src>` and the like; kept until shortly before it expires. */
export function mediaLinkQuery(campaignId: string, mediaId: string, variant?: MediaVariant) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "media", mediaId, "link", variant ?? "original"),
    queryFn: () => loadMediaLink(campaignId, mediaId, variant),
    ...cachePolicy("signedUrl"),
  });
}

/** Links that came along with covers go where `mediaLinkQuery` looks for them, so their pictures ask for none. */
export function keepMediaLinks(client: QueryClient, campaignId: string, covers: readonly Pick<AssetCover, "links">[]): void {
  for (const { variant, ...link } of covers.flatMap((cover) => cover.links)) {
    client.setQueryData(mediaLinkQuery(campaignId, link.mediaId, variant).queryKey, link);
  }
}

/** One cache entry per role, so a cover never stands in for a map. */
const PICTURE_KEYS: Record<PictureRole, string> = { COVER: "covers", MAP: "maps", BATTLEMAP: "battlemaps" };

/** The size each picture usually shows in; its link comes along with the answer. */
const PICTURE_VARIANTS: Record<PictureRole, MediaVariant> = { COVER: "thumbnail", MAP: "display", BATTLEMAP: "display" };

/** The cover pictures of a list page's assets with their links (one request for the whole page). */
export function assetCoversQuery(campaignId: string, assetIds: readonly string[], role: PictureRole = "COVER") {
  const ids = [...new Set(assetIds)].sort();
  return queryOptions({
    queryKey: campaignKey(campaignId, "media", PICTURE_KEYS[role], ...ids),
    queryFn: async ({ client }) => {
      if (ids.length === 0) return new Map<string, AssetCover>();
      const { data } = await listAssetCovers(campaignId, ids, role, PICTURE_VARIANTS[role]);
      keepMediaLinks(client, campaignId, data);
      return new Map<string, AssetCover>(data.map((cover) => [cover.assetId, cover]));
    },
    ...cachePolicy("list"),
  });
}

/**
 * Every picture of some pieces of content (cover first, then the further ones), in the order of
 * `assetIds`, with the links of their thumbnails (an overview's gallery, the game table's pictures).
 */
export function assetPicturesQuery(campaignId: string, assetIds: readonly string[]) {
  const ids = [...new Set(assetIds)];
  return queryOptions({
    queryKey: campaignKey(campaignId, "media", "pictures", ...ids),
    queryFn: async ({ client }): Promise<AssetPicture[]> => {
      if (ids.length === 0) return [];
      const { data } = await listAssetPictures(campaignId, ids, "thumbnail");
      keepMediaLinks(client, campaignId, data);
      return data;
    },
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
