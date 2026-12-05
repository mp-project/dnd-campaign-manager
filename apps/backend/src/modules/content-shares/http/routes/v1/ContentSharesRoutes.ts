import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { errorResponseDto } from "#core/http/dto";
import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { CreateContentShareSchema } from "#src/modules/content-shares/domain/dto/CreateContentShareDto";
import {
  RequestContentShareItemParamsSchema,
  RequestContentSharesParamsSchema,
  RequestContentSharesQuerySchema,
} from "#src/modules/content-shares/domain/dto/RequestContentShareDto";
import {
  ResponseContentShareFullSchema,
  ResponseContentShareListSchema,
  ResponseContentShareSchema,
  ResponseSharedContentSchema,
} from "#src/modules/content-shares/domain/dto/ResponseContentShareDto";
import { UpdateContentShareSchema } from "#src/modules/content-shares/domain/dto/UpdateContentShareDto";
import { CreateContentShareController } from "#src/modules/content-shares/http/controller/CreateContentShareController";
import { GetContentShareController } from "#src/modules/content-shares/http/controller/GetContentShareController";
import { GetSharedContentController } from "#src/modules/content-shares/http/controller/GetSharedContentController";
import { ListContentSharesController } from "#src/modules/content-shares/http/controller/ListContentSharesController";
import { RevokeContentShareController } from "#src/modules/content-shares/http/controller/RevokeContentShareController";
import { UpdateContentShareController } from "#src/modules/content-shares/http/controller/UpdateContentShareController";
import { CONTENT_SHARES_PERMISSIONS } from "#src/modules/content-shares/permissions/ContentSharesPermissions";

type ContentSharesRouteControllers = {
  listContentSharesController: ListContentSharesController;
  getContentShareController: GetContentShareController;
  getSharedContentController: GetSharedContentController;
  createContentShareController: CreateContentShareController;
  updateContentShareController: UpdateContentShareController;
  revokeContentShareController: RevokeContentShareController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Content shares"];

const readErrorResponses = errorResponses(401, 403, 404);

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

export function registerContentSharesRoutes(
  app: FastifyInstance,
  controllers: ContentSharesRouteControllers,
): void {
  app.get(
    "/campaigns/:campaignId/shares",
    {
      config: {
        permission: { key: CONTENT_SHARES_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "listContentShares",
        security,
        params: RequestContentSharesParamsSchema,
        querystring: RequestContentSharesQuerySchema,
        response: {
          200: ResponseContentShareListSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listContentSharesController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/shares",
    {
      config: {
        permission: { key: CONTENT_SHARES_PERMISSIONS.create },
      },
      schema: {
        tags,
        operationId: "createContentShare",
        security,
        params: RequestContentSharesParamsSchema,
        body: CreateContentShareSchema,
        response: {
          201: ResponseContentShareFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createContentShareController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/shares/:shareId",
    {
      config: {
        permission: { key: CONTENT_SHARES_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "getContentShare",
        security,
        params: RequestContentShareItemParamsSchema,
        response: {
          200: ResponseContentShareSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getContentShareController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/shares/:shareId/content",
    {
      config: {
        permission: { key: CONTENT_SHARES_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "getSharedContent",
        description:
          "The shared content as the owning module shows it to players; `assetType` names that module.",
        security,
        params: RequestContentShareItemParamsSchema,
        response: {
          200: ResponseSharedContentSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getSharedContentController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/shares/:shareId",
    {
      config: {
        permission: { key: CONTENT_SHARES_PERMISSIONS.update },
      },
      schema: {
        tags,
        operationId: "updateContentShare",
        security,
        params: RequestContentShareItemParamsSchema,
        body: UpdateContentShareSchema,
        response: {
          200: ResponseContentShareFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateContentShareController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/shares/:shareId",
    {
      config: {
        whileReadOnly: "revoking only ends what players see",
        permission: { key: CONTENT_SHARES_PERMISSIONS.revoke },
      },
      schema: {
        tags,
        operationId: "revokeContentShare",
        security,
        params: RequestContentShareItemParamsSchema,
        response: {
          204: z.null(),
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.revokeContentShareController.handle(request)),
  );
}
