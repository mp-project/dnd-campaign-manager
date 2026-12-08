import type { FastifyInstance } from "fastify";

import { READS_ONLY } from "#core/campaign/campaignWrites";
import { sendHttpResponse } from "#core/http/httpResponse";
import { LookupAssetsSchema, ResponseLookupAssetsSchema } from "#src/modules/assets/domain/dto/LookupAssetsDto";
import type { LookupCampaignAssetsController } from "#src/modules/assets/http/controller/LookupCampaignAssetsController";

import { errorResponseDto } from "#core/http/dto";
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
  ResponseAssetFullSchema,
  ResponseUpdateAssetSchema,
  ResponseAssetListSchema,
  ResponseAssetSchema,
} from "#src/modules/assets/domain/dto/ResponseAssetDto";
import {
  AssetLifecycleCommandSchema,
  UpdateAssetMetadataSchema,
} from "#src/modules/assets/domain/dto/UpdateAssetDto";
import { DeleteAssetController } from "#src/modules/assets/http/controller/DeleteAssetController";
import { RestoreAssetController } from "#src/modules/assets/http/controller/RestoreAssetController";
import { UpdateAssetController } from "#src/modules/assets/http/controller/UpdateAssetController";
import { GetAssetByIdController } from "#src/modules/assets/http/controller/GetAssetByIdController";
import { ListCampaignAssetsController } from "#src/modules/assets/http/controller/ListCampaignAssetsController";
import { ListCampaignCatalogController } from "#src/modules/assets/http/controller/ListCampaignCatalogController";
import { ListCatalogController } from "#src/modules/assets/http/controller/ListCatalogController";
import { ASSETS_PERMISSIONS } from "#src/modules/assets/permissions/AssetsPermissions";

type AssetsRouteControllers = {
  listCampaignAssetsController: ListCampaignAssetsController;
  lookupCampaignAssetsController: LookupCampaignAssetsController;
  getAssetByIdController: GetAssetByIdController;
  listCampaignCatalogController: ListCampaignCatalogController;
  listCatalogController: ListCatalogController;
  updateAssetController: UpdateAssetController;
  deleteAssetController: DeleteAssetController;
  restoreAssetController: RestoreAssetController;
};

const security = [{ bearerAuth: [] }] as const;

const readErrorResponses = {
  401: errorResponseDto,
  403: errorResponseDto,
  404: errorResponseDto,
} as const;

const writeErrorResponses = {
  400: errorResponseDto,
  ...readErrorResponses,
  409: errorResponseDto,
  412: errorResponseDto,
} as const;

export function registerAssetsRoutes(
  app: FastifyInstance,
  controllers: AssetsRouteControllers,
): void {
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
      config: { permission: { key: ASSETS_PERMISSIONS.read }, whileReadOnly: READS_ONLY },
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

  app.patch(
    "/assets/:assetId",
    {
      config: {
        permission: {
          key: ASSETS_PERMISSIONS.updateMetadata,
        },
      },
      schema: {
        tags: ["Assets"],
        operationId: "updateAsset",
        security,
        params: RequestAssetParamsSchema,
        body: UpdateAssetMetadataSchema,
        response: {
          200: ResponseUpdateAssetSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateAssetController.handle(request)),
  );

  app.delete(
    "/assets/:assetId",
    {
      config: {
        permission: {
          key: ASSETS_PERMISSIONS.archive,
        },
      },
      schema: {
        tags: ["Assets"],
        operationId: "deleteAsset",
        security,
        params: RequestAssetParamsSchema,
        querystring: AssetLifecycleCommandSchema,
        response: {
          200: ResponseAssetFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteAssetController.handle(request)),
  );

  app.post(
    "/assets/:assetId/restore",
    {
      config: {
        permission: {
          key: ASSETS_PERMISSIONS.restore,
        },
      },
      schema: {
        tags: ["Assets"],
        operationId: "restoreAsset",
        security,
        params: RequestAssetParamsSchema,
        body: AssetLifecycleCommandSchema,
        response: {
          200: ResponseAssetFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.restoreAssetController.handle(request)),
  );
}
