import type { FastifyInstance } from "fastify";

import { READS_ONLY } from "#core/campaign/campaignWrites";
import { sendHttpResponse } from "#core/http/httpResponse";
import { LookupAssetsSchema, ResponseLookupAssetsSchema } from "#src/modules/assets/domain/dto/LookupAssetsDto";
import type { LookupCampaignAssetsController } from "#src/modules/assets/http/controller/LookupCampaignAssetsController";

import {
  RequestAssetLicenseParamsSchema,
  ResponseAssetLicenseSchema,
  RequestContentLanguagesParamsSchema,
  ResponseContentLanguagesSchema,
  UpdateAssetLanguageSchema,
  UpdateAssetLicenseSchema,
} from "#src/modules/assets/domain/dto/AssetLicenseDto";
import {
  ImportAssetTranslationsSchema,
  RequestAssetTranslationParamsSchema,
  RequestAssetTranslationsParamsSchema,
  RequestAssetTranslationsQuerySchema,
  ResponseAssetTranslationSchema,
  ResponseAssetTranslationsSchema,
  ResponseImportedTranslationsSchema,
  UpdateAssetTranslationSchema,
} from "#src/modules/assets/domain/dto/AssetTranslationDto";
import type { GetAssetLicenseController } from "#src/modules/assets/http/controller/GetAssetLicenseController";
import type { UpdateAssetLanguageController } from "#src/modules/assets/http/controller/UpdateAssetLanguageController";
import type { GetAssetTranslationController } from "#src/modules/assets/http/controller/GetAssetTranslationController";
import type { ImportAssetTranslationsController } from "#src/modules/assets/http/controller/ImportAssetTranslationsController";
import type { ListAssetTranslationsController } from "#src/modules/assets/http/controller/ListAssetTranslationsController";
import type { UpdateAssetTranslationController } from "#src/modules/assets/http/controller/UpdateAssetTranslationController";
import type { ListContentLanguagesController } from "#src/modules/assets/http/controller/ListContentLanguagesController";
import type { UpdateAssetLicenseController } from "#src/modules/assets/http/controller/UpdateAssetLicenseController";
import { errorResponseDto } from "#core/http/dto";
import { errorResponses } from "#core/http/errorResponses";
import {
  RequestAssetParamsSchema,
  RequestCampaignAssetsParamsSchema,
  RequestCampaignAssetsQuerySchema,
  RequestCampaignCatalogParamsSchema,
  RequestCampaignCatalogQuerySchema,
  RequestCatalogParamsSchema,
  RequestCatalogQuerySchema,
} from "#src/modules/assets/domain/dto/RequestAssetDto";
import {
  ResponseAssetListSchema,
  ResponseAssetSchema,
} from "#src/modules/assets/domain/dto/ResponseAssetDto";
import { GetAssetByIdController } from "#src/modules/assets/http/controller/GetAssetByIdController";
import { ListCampaignAssetsController } from "#src/modules/assets/http/controller/ListCampaignAssetsController";
import { ListCampaignCatalogController } from "#src/modules/assets/http/controller/ListCampaignCatalogController";
import { ListCatalogController } from "#src/modules/assets/http/controller/ListCatalogController";
import { ASSETS_PERMISSIONS } from "#src/modules/assets/permissions/AssetsPermissions";

import type { ListMyRecentContentController } from "#src/modules/assets/http/controller/ListMyRecentContentController";
import { ResponseRecentContentSchema } from "#src/modules/assets/domain/dto/ResponseRecentContentDto";

type AssetsRouteControllers = {
  listCampaignAssetsController: ListCampaignAssetsController;
  lookupCampaignAssetsController: LookupCampaignAssetsController;
  getAssetByIdController: GetAssetByIdController;
  listCampaignCatalogController: ListCampaignCatalogController;
  listCatalogController: ListCatalogController;
  listMyRecentContentController: ListMyRecentContentController;
  getAssetLicenseController: GetAssetLicenseController;
  updateAssetLicenseController: UpdateAssetLicenseController;
  updateAssetLanguageController: UpdateAssetLanguageController;
  getAssetTranslationController: GetAssetTranslationController;
  updateAssetTranslationController: UpdateAssetTranslationController;
  listAssetTranslationsController: ListAssetTranslationsController;
  importAssetTranslationsController: ImportAssetTranslationsController;
  listContentLanguagesController: ListContentLanguagesController;
};

/** A page of texts with their originals (Markdown up to 50 000 characters each). */
const TRANSLATIONS_BODY_LIMIT = 8 * 1024 * 1024;

const security = [{ bearerAuth: [] }] as const;

const readErrorResponses = {
  401: errorResponseDto,
  403: errorResponseDto,
  404: errorResponseDto,
} as const;

export function registerAssetsRoutes(
  app: FastifyInstance,
  controllers: AssetsRouteControllers,
): void {
  app.get(
    "/me/recent-content",
    {
      config: { cache: "private", permission: { key: ASSETS_PERMISSIONS.read } },
      schema: {
        tags: ["Assets"],
        operationId: "listMyRecentContent",
        description:
          "Content the viewer changed lately in their active campaigns (from the history), not archived and still readable to them, most recent first (at most 8).",
        security,
        response: { 200: ResponseRecentContentSchema, ...errorResponses(401, 403) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listMyRecentContentController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/assets",
    {
      config: {
        permission: {
          key: ASSETS_PERMISSIONS.read,
          hideAsNotFoundForPlayers: true,
        },
      },
      schema: {
        tags: ["Assets"],
        operationId: "listCampaignAssets",
        security,
        params: RequestCampaignAssetsParamsSchema,
        querystring: RequestCampaignAssetsQuerySchema,
        response: {
          200: ResponseAssetListSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listCampaignAssetsController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/assets/lookup",
    {
      config: { readsContent: true, permission: { key: ASSETS_PERMISSIONS.read }, whileReadOnly: READS_ONLY },
      schema: {
        tags: ["Assets"],
        operationId: "lookupCampaignAssets",
        description:
          "Current name and type of up to 100 assets the viewer may read (mentions); others are left out.",
        security,
        params: RequestCampaignAssetsParamsSchema,
        body: LookupAssetsSchema,
        response: {
          200: ResponseLookupAssetsSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) =>
      sendHttpResponse(reply, await controllers.lookupCampaignAssetsController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/assets/:assetId/license",
    {
      config: { permission: { key: ASSETS_PERMISSIONS.read } },
      schema: {
        tags: ["Assets"],
        operationId: "getAssetLicense",
        description: "The licence content is under with whom to name, the language it is in and those it is translated into, for everybody who may read the content.",
        security,
        params: RequestAssetLicenseParamsSchema,
        response: { 200: ResponseAssetLicenseSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getAssetLicenseController.handle(request)),
  );

  app.put(
    "/campaigns/:campaignId/assets/:assetId/license",
    {
      config: { permission: { key: ASSETS_PERMISSIONS.updateLicense } },
      schema: {
        tags: ["Assets"],
        operationId: "updateAssetLicense",
        description: "States the licence of content or takes the statement back (`null`), for whoever may edit the content.",
        security,
        params: RequestAssetLicenseParamsSchema,
        body: UpdateAssetLicenseSchema,
        response: { 200: ResponseAssetLicenseSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateAssetLicenseController.handle(request)),
  );

  app.put(
    "/campaigns/:campaignId/assets/:assetId/language",
    {
      config: { permission: { key: ASSETS_PERMISSIONS.updateLanguage } },
      schema: {
        tags: ["Assets"],
        operationId: "updateAssetLanguage",
        description: "States the language the texts of content are in, or takes the statement back (`null`), for whoever may edit the content.",
        security,
        params: RequestAssetLicenseParamsSchema,
        body: UpdateAssetLanguageSchema,
        response: { 200: ResponseAssetLicenseSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateAssetLanguageController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/assets/:assetId/translations/:language",
    {
      config: { permission: { key: ASSETS_PERMISSIONS.updateLanguage } },
      schema: {
        tags: ["Assets"],
        operationId: "getAssetTranslation",
        description: "Every text of content next to its translation into a language, for whoever may edit the content.",
        security,
        params: RequestAssetTranslationParamsSchema,
        response: { 200: ResponseAssetTranslationSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getAssetTranslationController.handle(request)),
  );

  app.put(
    "/campaigns/:campaignId/assets/:assetId/translations/:language",
    {
      config: { permission: { key: ASSETS_PERMISSIONS.updateLanguage } },
      schema: {
        tags: ["Assets"],
        operationId: "updateAssetTranslation",
        description:
          "Makes these texts the translation of content into a language; what is left out stays the original's, without any text the translation is removed.",
        security,
        params: RequestAssetTranslationParamsSchema,
        body: UpdateAssetTranslationSchema,
        response: { 200: ResponseAssetTranslationSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateAssetTranslationController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/translations/:language",
    {
      config: { permission: { key: ASSETS_PERMISSIONS.updateLanguage } },
      schema: {
        tags: ["Assets"],
        operationId: "listAssetTranslations",
        description:
          "The texts of the campaign's content next to their translation, page by page, for a translation file (game master and editors). Archived content, content without a stated language and what members write themselves stay out.",
        security,
        params: RequestAssetTranslationsParamsSchema,
        querystring: RequestAssetTranslationsQuerySchema,
        response: { 200: ResponseAssetTranslationsSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listAssetTranslationsController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/translations/:language/import",
    {
      bodyLimit: TRANSLATIONS_BODY_LIMIT,
      config: { permission: { key: ASSETS_PERMISSIONS.updateLanguage } },
      schema: {
        tags: ["Assets"],
        operationId: "importAssetTranslations",
        description:
          "Adds translated texts of a file to content the campaign holds (found by id, origin, else kind and name); with `apply` false it only tells what would change. The content itself, other languages and texts the file leaves out stay as they are.",
        security,
        params: RequestAssetTranslationsParamsSchema,
        body: ImportAssetTranslationsSchema,
        response: { 200: ResponseImportedTranslationsSchema, ...errorResponses(400, 401, 403, 404, 409, 413) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.importAssetTranslationsController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/content-languages",
    {
      config: { permission: { key: ASSETS_PERMISSIONS.read } },
      schema: {
        tags: ["Assets"],
        operationId: "listContentLanguages",
        description: "The languages content the member reads in the campaign is in or translated into.",
        security,
        params: RequestContentLanguagesParamsSchema,
        response: { 200: ResponseContentLanguagesSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listContentLanguagesController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/catalog/:assetType",
    {
      config: {
        permission: {
          key: ASSETS_PERMISSIONS.readCatalog,
          hideAsNotFoundForPlayers: true,
        },
      },
      schema: {
        tags: ["Assets"],
        operationId: "listCampaignAssetCatalog",
        security,
        params: RequestCampaignCatalogParamsSchema,
        querystring: RequestCampaignCatalogQuerySchema,
        response: {
          200: ResponseAssetListSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listCampaignCatalogController.handle(request)),
  );

  app.get(
    "/assets/:assetId",
    {
      config: {
        permission: {
          key: ASSETS_PERMISSIONS.read,
        },
      },
      schema: {
        tags: ["Assets"],
        operationId: "getAssetById",
        security,
        params: RequestAssetParamsSchema,
        response: {
          200: ResponseAssetSchema,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getAssetByIdController.handle(request)),
  );

  app.get(
    "/catalog/:assetType",
    {
      config: {
        permission: {
          key: ASSETS_PERMISSIONS.readCatalog,
        },
      },
      schema: {
        tags: ["Assets"],
        operationId: "listAssetCatalog",
        security,
        params: RequestCatalogParamsSchema,
        querystring: RequestCatalogQuerySchema,
        response: {
          200: ResponseAssetListSchema,
          400: errorResponseDto,
          401: errorResponseDto,
          403: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listCatalogController.handle(request)),
  );
}
