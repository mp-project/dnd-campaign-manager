import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { errorResponseDto } from "#core/http/dto";
import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { CreateAssetLinkSchema } from "#src/modules/asset-links/domain/dto/CreateAssetLinkDto";
import {
  RequestAssetLinkItemParamsSchema,
  RequestAssetLinksParamsSchema,
  RequestAssetLinksQuerySchema,
} from "#src/modules/asset-links/domain/dto/RequestAssetLinkDto";
import {
  ResponseAssetLinkFullSchema,
  ResponseAssetLinkListSchema,
  ResponseAssetUsagesSchema,
  ResponseUpdateAssetLinkSchema,
} from "#src/modules/asset-links/domain/dto/ResponseAssetLinkDto";
import { UpdateAssetLinkSchema } from "#src/modules/asset-links/domain/dto/UpdateAssetLinkDto";
import { CreateAssetLinkController } from "#src/modules/asset-links/http/controller/CreateAssetLinkController";
import { DeleteAssetLinkController } from "#src/modules/asset-links/http/controller/DeleteAssetLinkController";
import { GetAssetUsagesController } from "#src/modules/asset-links/http/controller/GetAssetUsagesController";
import { ListAssetLinksController } from "#src/modules/asset-links/http/controller/ListAssetLinksController";
import { UpdateAssetLinkController } from "#src/modules/asset-links/http/controller/UpdateAssetLinkController";
import { ASSET_LINKS_PERMISSIONS } from "#src/modules/asset-links/permissions/AssetLinksPermissions";

export type AssetLinksRouteControllers = {
  listAssetLinksController: ListAssetLinksController;
  createAssetLinkController: CreateAssetLinkController;
  updateAssetLinkController: UpdateAssetLinkController;
  deleteAssetLinkController: DeleteAssetLinkController;
  getAssetUsagesController: GetAssetUsagesController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Asset Links"];

const readErrorResponses = errorResponses(401, 403, 404);

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

export function registerAssetLinksRoutes(
  app: FastifyInstance,
  controllers: AssetLinksRouteControllers,
): void {
  app.get(
    "/campaigns/:campaignId/assets/:assetId/links",
    {
      config: {
        permission: {
          key: ASSET_LINKS_PERMISSIONS.read,
          hideAsNotFoundForPlayers: true,
        },
      },
      schema: {
        tags,
        operationId: "listAssetLinks",
        security,
        params: RequestAssetLinksParamsSchema,
        querystring: RequestAssetLinksQuerySchema,
        response: {
          200: ResponseAssetLinkListSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listAssetLinksController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/assets/:assetId/links",
    {
      config: {
        permission: { key: ASSET_LINKS_PERMISSIONS.create },
      },
      schema: {
        tags,
        operationId: "createAssetLink",
        security,
        params: RequestAssetLinksParamsSchema,
        body: CreateAssetLinkSchema,
        response: {
          201: ResponseAssetLinkFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createAssetLinkController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/assets/:assetId/links/:linkId",
    {
      config: {
        permission: { key: ASSET_LINKS_PERMISSIONS.update },
      },
      schema: {
        tags,
        operationId: "updateAssetLink",
        security,
        params: RequestAssetLinkItemParamsSchema,
        body: UpdateAssetLinkSchema,
        response: {
          200: ResponseUpdateAssetLinkSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateAssetLinkController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/assets/:assetId/links/:linkId",
    {
      config: {
        permission: { key: ASSET_LINKS_PERMISSIONS.delete },
      },
      schema: {
        tags,
        operationId: "deleteAssetLink",
        security,
        params: RequestAssetLinkItemParamsSchema,
        response: {
          204: z.null(),
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteAssetLinkController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/assets/:assetId/usages",
    {
      config: {
        permission: {
          key: ASSET_LINKS_PERMISSIONS.readUsages,
          hideAsNotFoundForPlayers: true,
        },
      },
      schema: {
        tags,
        operationId: "getAssetUsages",
        security,
        params: RequestAssetLinksParamsSchema,
        response: {
          200: ResponseAssetUsagesSchema,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getAssetUsagesController.handle(request)),
  );
}
