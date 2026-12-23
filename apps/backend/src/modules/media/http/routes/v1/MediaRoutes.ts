import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { READS_ONLY } from "#core/campaign/campaignWrites";
import { errorResponseDto } from "#core/http/dto";
import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { MEDIA_READ_ROUTE_RATE_LIMIT } from "#core/http/rateLimit";
import { ListAssetCoversSchema, ResponseAssetCoverListSchema } from "#src/modules/media/domain/dto/AssetCoversDto";
import { ListAssetPicturesSchema, ResponseAssetPictureListSchema } from "#src/modules/media/domain/dto/AssetPicturesDto";
import {
  ListMediaLinksSchema,
  RequestMediaLinkContentParamsSchema,
  ResponseMediaLinkListSchema,
  ResponseMediaLinkSchema,
} from "#src/modules/media/domain/dto/MediaLinkDto";
import {
  AttachMediaSchema,
  CreateMediaUploadSchema,
  RequestAssetMediaItemParamsSchema,
  RequestAssetMediaParamsSchema,
  RequestAssetMediaQuerySchema,
  RequestMediaContentQuerySchema,
  RequestMediaItemParamsSchema,
  RequestMediaParamsSchema,
  RequestMediaQuerySchema,
  RequestMediaUploadParamsSchema,
  RequestMediaUploadPartParamsSchema,
  UpdateAssetMediaSchema,
} from "#src/modules/media/domain/dto/RequestMediaDto";
import {
  ResponseAssetMediaFullSchema,
  ResponseAssetMediaListSchema,
  ResponseCompleteMediaUploadSchema,
  ResponseCreateMediaUploadSchema,
  ResponseMediaListSchema,
  ResponseMediaRemovedSchema,
  ResponseMediaSchema,
  ResponseMediaUploadPartSchema,
  ResponseMediaUploadSchema,
  ResponseUpdateAssetMediaSchema,
} from "#src/modules/media/domain/dto/ResponseMediaDto";
import { AbortMediaUploadController } from "#src/modules/media/http/controller/AbortMediaUploadController";
import { AttachMediaController } from "#src/modules/media/http/controller/AttachMediaController";
import { CompleteMediaUploadController } from "#src/modules/media/http/controller/CompleteMediaUploadController";
import { CreateMediaUploadController } from "#src/modules/media/http/controller/CreateMediaUploadController";
import { DeleteMediaController } from "#src/modules/media/http/controller/DeleteMediaController";
import { DetachMediaController } from "#src/modules/media/http/controller/DetachMediaController";
import { GetMediaContentController } from "#src/modules/media/http/controller/GetMediaContentController";
import { GetMediaController } from "#src/modules/media/http/controller/GetMediaController";
import { GetMediaLinkContentController } from "#src/modules/media/http/controller/GetMediaLinkContentController";
import { GetMediaLinkController } from "#src/modules/media/http/controller/GetMediaLinkController";
import { GetMediaUploadController } from "#src/modules/media/http/controller/GetMediaUploadController";
import { ListAssetMediaController } from "#src/modules/media/http/controller/ListAssetMediaController";
import { ListMediaController } from "#src/modules/media/http/controller/ListMediaController";
import { ListAssetCoversController } from "#src/modules/media/http/controller/ListAssetCoversController";
import { ListAssetPicturesController } from "#src/modules/media/http/controller/ListAssetPicturesController";
import { ListMediaLinksController } from "#src/modules/media/http/controller/ListMediaLinksController";
import { UpdateAssetMediaController } from "#src/modules/media/http/controller/UpdateAssetMediaController";
import { UploadMediaPartController } from "#src/modules/media/http/controller/UploadMediaPartController";
import { MEDIA_PERMISSIONS } from "#src/modules/media/permissions/MediaPermissions";

import type { SetCampaignPictureController } from "#src/modules/media/http/controller/SetCampaignPictureController";
import type { GetCampaignPictureController } from "#src/modules/media/http/controller/GetCampaignPictureController";
import type { ListMyCampaignPicturesController } from "#src/modules/media/http/controller/ListMyCampaignPicturesController";
import {
  RequestCampaignPictureParamsSchema,
  ResponseCampaignPictureSchema,
  ResponseMyCampaignPicturesSchema,
  SetCampaignPictureSchema,
} from "#src/modules/media/domain/dto/CampaignPictureDto";

type MediaRouteControllers = {
  setCampaignPictureController: SetCampaignPictureController;
  getCampaignPictureController: GetCampaignPictureController;
  listMyCampaignPicturesController: ListMyCampaignPicturesController;
  listMediaController: ListMediaController;
  createMediaUploadController: CreateMediaUploadController;
  getMediaUploadController: GetMediaUploadController;
  uploadMediaPartController: UploadMediaPartController;
  completeMediaUploadController: CompleteMediaUploadController;
  abortMediaUploadController: AbortMediaUploadController;
  getMediaController: GetMediaController;
  getMediaContentController: GetMediaContentController;
  getMediaLinkController: GetMediaLinkController;
  listMediaLinksController: ListMediaLinksController;
  listAssetCoversController: ListAssetCoversController;
  listAssetPicturesController: ListAssetPicturesController;
  getMediaLinkContentController: GetMediaLinkContentController;
  deleteMediaController: DeleteMediaController;
  listAssetMediaController: ListAssetMediaController;
  attachMediaController: AttachMediaController;
  updateAssetMediaController: UpdateAssetMediaController;
  detachMediaController: DetachMediaController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Media"];

const readErrorResponses = errorResponses(401, 403, 404);

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

export function registerMediaRoutes(
  app: FastifyInstance,
  controllers: MediaRouteControllers,
): void {
  app.get(
    "/campaigns/:campaignId/media",
    {
      config: {
        permission: { key: MEDIA_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
        rateLimit: MEDIA_READ_ROUTE_RATE_LIMIT,
      },
      schema: {
        tags,
        operationId: "listMedia",
        security,
        params: RequestMediaParamsSchema,
        querystring: RequestMediaQuerySchema,
        response: { 200: ResponseMediaListSchema, 400: errorResponseDto, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listMediaController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/media/uploads",
    {
      config: { permission: { key: MEDIA_PERMISSIONS.upload } },
      schema: {
        tags,
        operationId: "createMediaUpload",
        description:
          "Announces a file and checks the limits of the campaign owner. Then send the parts and complete the upload.",
        security,
        params: RequestMediaParamsSchema,
        body: CreateMediaUploadSchema,
        response: {
          201: ResponseCreateMediaUploadSchema,
          400: errorResponseDto,
          ...readErrorResponses,
          413: errorResponseDto,
          415: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createMediaUploadController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/media/uploads/:uploadId",
    {
      config: { permission: { key: MEDIA_PERMISSIONS.upload } },
      schema: {
        tags,
        operationId: "getMediaUpload",
        description: "Tells which parts have arrived, so an interrupted upload can continue.",
        security,
        params: RequestMediaUploadParamsSchema,
        response: { 200: ResponseMediaUploadSchema, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getMediaUploadController.handle(request)),
  );

  app.put(
    "/campaigns/:campaignId/media/uploads/:uploadId/parts/:partNumber",
    {
      config: { permission: { key: MEDIA_PERMISSIONS.upload } },
      schema: {
        tags,
        operationId: "uploadMediaPart",
        description:
          "Body: the bytes of one part as application/octet-stream. Parts can arrive in any order and be sent again.",
        consumes: ["application/octet-stream"],
        security,
        params: RequestMediaUploadPartParamsSchema,
        response: { 200: ResponseMediaUploadPartSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.uploadMediaPartController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/media/uploads/:uploadId/complete",
    {
      config: { permission: { key: MEDIA_PERMISSIONS.upload } },
      schema: {
        tags,
        operationId: "completeMediaUpload",
        description:
          "Joins the parts and checks the content. Answers 409 with `missingParts` if some are missing.",
        security,
        params: RequestMediaUploadParamsSchema,
        response: {
          201: ResponseCompleteMediaUploadSchema,
          ...writeErrorResponses,
          415: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.completeMediaUploadController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/media/uploads/:uploadId",
    {
      config: { permission: { key: MEDIA_PERMISSIONS.upload }, whileReadOnly: "aborting frees an open upload" },
      schema: {
        tags,
        operationId: "abortMediaUpload",
        security,
        params: RequestMediaUploadParamsSchema,
        response: { 200: ResponseMediaRemovedSchema, ...readErrorResponses, 409: errorResponseDto },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.abortMediaUploadController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/media/:mediaId",
    {
      config: {
        permission: { key: MEDIA_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
        rateLimit: MEDIA_READ_ROUTE_RATE_LIMIT,
      },
      schema: {
        tags,
        operationId: "getMedia",
        security,
        params: RequestMediaItemParamsSchema,
        response: { 200: ResponseMediaSchema, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getMediaController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/media/:mediaId/content",
    {
      config: {
        cache: "signedLink",
        permission: { key: MEDIA_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
        rateLimit: MEDIA_READ_ROUTE_RATE_LIMIT,
      },
      schema: {
        tags,
        operationId: "getMediaContent",
        description:
          "Checks the rights of the viewer, then redirects to a short-lived link. `variant` asks for a smaller WebP version of an image.",
        security,
        params: RequestMediaItemParamsSchema,
        querystring: RequestMediaContentQuerySchema,
        response: readErrorResponses,
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getMediaContentController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/media/:mediaId/link",
    {
      config: {
        cache: "private",
        permission: { key: MEDIA_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
        rateLimit: MEDIA_READ_ROUTE_RATE_LIMIT,
      },
      schema: {
        tags,
        operationId: "getMediaLink",
        description:
          "Checks the rights like the content route and returns its short-lived link instead of redirecting, for `<img src>` and other places where the browser can't send the session token.",
        security,
        params: RequestMediaItemParamsSchema,
        querystring: RequestMediaContentQuerySchema,
        response: { 200: ResponseMediaLinkSchema, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getMediaLinkController.handle(request)),
  );

  app.get(
    "/me/campaign-pictures",
    {
      config: { cache: "private", permission: { key: MEDIA_PERMISSIONS.read }, rateLimit: MEDIA_READ_ROUTE_RATE_LIMIT },
      schema: {
        tags,
        operationId: "listMyCampaignPictures",
        description: "Links to the pictures of the viewer's active campaigns (display variant), for the dashboard; pictures not ready yet are left out.",
        security,
        response: { 200: ResponseMyCampaignPicturesSchema, ...errorResponses(401, 403) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listMyCampaignPicturesController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/picture",
    {
      config: { cache: "private", permission: { key: MEDIA_PERMISSIONS.read }, rateLimit: MEDIA_READ_ROUTE_RATE_LIMIT },
      schema: {
        tags,
        operationId: "getCampaignPicture",
        description: "The campaign's picture: a link to its display variant once ready (every member), the chosen file's id for game master and editors.",
        security,
        params: RequestCampaignPictureParamsSchema,
        response: { 200: ResponseCampaignPictureSchema, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getCampaignPictureController.handle(request)),
  );

  app.put(
    "/campaigns/:campaignId/picture",
    {
      config: { permission: { key: MEDIA_PERMISSIONS.campaignPicture } },
      schema: {
        tags,
        operationId: "setCampaignPicture",
        description:
          "Chooses one of the campaign's image files as its picture, or none (`mediaId` null); game master only. 404 for a file of another campaign, 409 `notPicture` for a file that isn't an image or was blocked.",
        security,
        params: RequestCampaignPictureParamsSchema,
        body: SetCampaignPictureSchema,
        response: { 204: z.null(), 400: errorResponseDto, ...errorResponses(401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.setCampaignPictureController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/media/links",
    {
      config: {
        whileReadOnly: READS_ONLY,
        permission: { key: MEDIA_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
        // Only reads, for a whole gallery at once.
        rateLimit: MEDIA_READ_ROUTE_RATE_LIMIT,
      },
      schema: {
        tags,
        operationId: "listMediaLinks",
        description:
          "The links of `getMediaLink` for many files at once. Files the viewer may not see, or that have no content yet, are left out.",
        security,
        params: RequestMediaParamsSchema,
        body: ListMediaLinksSchema,
        response: { 200: ResponseMediaLinkListSchema, 400: errorResponseDto, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listMediaLinksController.handle(request)),
  );

  app.get(
    "/media/links/:token",
    {
      config: {
        cache: "signedLink",
        public: "signed media link; the signature stands for the rights checked when it was handed out",
        rateLimit: MEDIA_READ_ROUTE_RATE_LIMIT,
      },
      schema: {
        tags,
        operationId: "getMediaLinkContent",
        description:
          "Delivers a link of `getMediaLink` when the storage can't sign links itself (local storage in development).",
        params: RequestMediaLinkContentParamsSchema,
        response: { 404: errorResponseDto },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getMediaLinkContentController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/media/:mediaId",
    {
      config: { permission: { key: MEDIA_PERMISSIONS.delete } },
      schema: {
        tags,
        operationId: "deleteMedia",
        security,
        params: RequestMediaItemParamsSchema,
        response: { 200: ResponseMediaRemovedSchema, ...readErrorResponses, 409: errorResponseDto },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteMediaController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/assets/:assetId/media",
    {
      config: {
        permission: { key: MEDIA_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
        rateLimit: MEDIA_READ_ROUTE_RATE_LIMIT,
      },
      schema: {
        tags,
        operationId: "listAssetMedia",
        security,
        params: RequestAssetMediaParamsSchema,
        querystring: RequestAssetMediaQuerySchema,
        response: { 200: ResponseAssetMediaListSchema, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listAssetMediaController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/assets/covers",
    {
      config: {
        readsContent: true,
        whileReadOnly: READS_ONLY,
        permission: { key: MEDIA_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
        // Only reads, for a whole list of content at once.
        rateLimit: MEDIA_READ_ROUTE_RATE_LIMIT,
      },
      schema: {
        tags,
        operationId: "listAssetCovers",
        description:
          "The cover picture (`COVER`, the primary one first; `role: MAP` a place's map, `BATTLEMAP` an encounter's battle map instead) of many assets at once, as a file to ask `listMediaLinks` for. Assets without a cover the viewer may see are left out.",
        security,
        params: RequestMediaParamsSchema,
        body: ListAssetCoversSchema,
        response: { 200: ResponseAssetCoverListSchema, 400: errorResponseDto, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listAssetCoversController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/assets/pictures",
    {
      config: {
        readsContent: true,
        whileReadOnly: READS_ONLY,
        permission: { key: MEDIA_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
        rateLimit: MEDIA_READ_ROUTE_RATE_LIMIT,
      },
      schema: {
        tags,
        operationId: "listAssetPictures",
        description:
          "Every picture of many assets at once: the cover, then the further pictures (`GALLERY`) in their order, by asset in the order asked. Players get only those shown with the content.",
        security,
        params: RequestMediaParamsSchema,
        body: ListAssetPicturesSchema,
        response: { 200: ResponseAssetPictureListSchema, 400: errorResponseDto, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listAssetPicturesController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/assets/:assetId/media",
    {
      config: { permission: { key: MEDIA_PERMISSIONS.attach } },
      schema: {
        tags,
        operationId: "attachMedia",
        security,
        params: RequestAssetMediaParamsSchema,
        body: AttachMediaSchema,
        response: { 201: ResponseAssetMediaFullSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.attachMediaController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/assets/:assetId/media/:assignmentId",
    {
      config: { permission: { key: MEDIA_PERMISSIONS.update } },
      schema: {
        tags,
        operationId: "updateAssetMedia",
        security,
        params: RequestAssetMediaItemParamsSchema,
        body: UpdateAssetMediaSchema,
        response: { 200: ResponseUpdateAssetMediaSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateAssetMediaController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/assets/:assetId/media/:assignmentId",
    {
      config: { permission: { key: MEDIA_PERMISSIONS.attach } },
      schema: {
        tags,
        operationId: "detachMedia",
        security,
        params: RequestAssetMediaItemParamsSchema,
        response: { 204: z.null(), ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.detachMediaController.handle(request)),
  );
}
