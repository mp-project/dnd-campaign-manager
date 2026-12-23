import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type MediaLink = ApiData<"getMediaLink">;
/** Without a variant the original; a variant that isn't ready yet delivers the original too. */
export type MediaVariant = "thumbnail" | "display";

/** The most ids `listMediaLinks` takes at once. */
export const MEDIA_LINKS_MAX_IDS = 100;

/** A link the browser loads without the session token (`<img src>`), checked like the content. */
export function getMediaLink(campaignId: string, mediaId: string, variant?: MediaVariant) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/media/{mediaId}/link", {
      params: { path: { campaignId, mediaId }, query: variant ? { variant } : {} },
    }),
  );
}

/** Links for many files at once; files the viewer may not see are left out. */
export function listMediaLinks(campaignId: string, mediaIds: string[], variant?: MediaVariant) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/media/links", {
      params: { path: { campaignId } },
      body: variant ? { mediaIds, variant } : { mediaIds },
    }),
  );
}

/** The square part of a picture that is shown: left, top and side as shares of it. */
export type PictureCrop = { x: number; y: number; width: number };
export type AssetCover = ApiData<"listAssetCovers">["data"][number];
export type AssetMedia = ApiData<"listAssetMedia">["data"][number];
export type MediaFile = ApiData<"completeMediaUpload">;

/** Which picture of an asset: its cover, (places) its map or (encounters) its battle map. */
export type PictureRole = "COVER" | "MAP" | "BATTLEMAP";

/** The cover pictures (or maps, battle maps) of many assets; assets without one the viewer may see are left out. */
export function listAssetCovers(campaignId: string, assetIds: string[], role: PictureRole, variant: MediaVariant) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/assets/covers", {
      params: { path: { campaignId } },
      body: { assetIds, role, variants: [variant] },
    }),
  );
}

export type AssetPicture = ApiData<"listAssetPictures">["data"][number];

/** Every picture of many assets (cover first, then the further ones), by asset in the order given. */
export function listAssetPictures(campaignId: string, assetIds: string[], variant: MediaVariant) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/assets/pictures", {
      params: { path: { campaignId } },
      body: { assetIds, variants: [variant] },
    }),
  );
}

/** Pictures and documents attached to one asset (players only get what is attached for them). */
export function listAssetMedia(campaignId: string, assetId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/assets/{assetId}/media", {
      params: { path: { campaignId, assetId }, query: { languages: "all" } },
    }),
  );
}

export type CreateMediaUploadBody = NonNullable<operations["createMediaUpload"]["requestBody"]>["content"]["application/json"];

/** Announces an upload: size and type are checked before any byte is sent. */
export function createMediaUpload(campaignId: string, body: CreateMediaUploadBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/media/uploads", { params: { path: { campaignId } }, body }));
}

/** One part of an announced upload, as raw bytes; parts may come in any order and again. */
export function uploadMediaPart(campaignId: string, uploadId: string, partNumber: number, content: Blob) {
  return unwrap(
    api.PUT("/api/v1/campaigns/{campaignId}/media/uploads/{uploadId}/parts/{partNumber}", {
      params: { path: { campaignId, uploadId, partNumber } },
      // The route takes the bytes as they are; the document describes no body for it.
      body: content as never,
      bodySerializer: (body: unknown) => body as Blob,
      headers: { "Content-Type": "application/octet-stream" },
    }),
  );
}

export function completeMediaUpload(campaignId: string, uploadId: string) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/media/uploads/{uploadId}/complete", {
      params: { path: { campaignId, uploadId } },
    }),
  );
}

/** Gives up an upload that failed, so it doesn't count against the open uploads. */
export function abortMediaUpload(campaignId: string, uploadId: string) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/media/uploads/{uploadId}", { params: { path: { campaignId, uploadId } } }),
  );
}

export type AttachMediaBody = NonNullable<operations["attachMedia"]["requestBody"]>["content"]["application/json"];
export type UpdateAssetMediaBody = NonNullable<operations["updateAssetMedia"]["requestBody"]>["content"]["application/json"];

export function attachMedia(campaignId: string, assetId: string, body: AttachMediaBody) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/assets/{assetId}/media", { params: { path: { campaignId, assetId } }, body }),
  );
}

export function updateAssetMedia(campaignId: string, assetId: string, assignmentId: string, body: UpdateAssetMediaBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/assets/{assetId}/media/{assignmentId}", {
      params: { path: { campaignId, assetId, assignmentId } },
      body,
    }),
  );
}

export function detachMedia(campaignId: string, assetId: string, assignmentId: string) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/assets/{assetId}/media/{assignmentId}", {
      params: { path: { campaignId, assetId, assignmentId } },
    }),
  );
}

/** The campaign's picture: a link to its display variant once ready, the chosen file for game master and editors. */
export function getCampaignPicture(campaignId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/picture", { params: { path: { campaignId } } }));
}

/** The pictures of the account's active campaigns that are ready to show (dashboard). */
export function listMyCampaignPictures() {
  return unwrap(api.GET("/api/v1/me/campaign-pictures"));
}

/** The game master chooses one of the campaign's image files as its picture (null: none). */
export function setCampaignPicture(campaignId: string, mediaId: string | null) {
  return unwrap(api.PUT("/api/v1/campaigns/{campaignId}/picture", { params: { path: { campaignId } }, body: { mediaId } }));
}
