import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { errorResponseDto } from "#core/http/dto";
import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { CreateTagSchema } from "#src/modules/tags/domain/dto/CreateTagDto";
import {
  RequestAssetTagsParamsSchema,
  RequestDeleteTagQuerySchema,
  RequestTagItemParamsSchema,
  RequestTagsParamsSchema,
  RequestTagsQuerySchema,
} from "#src/modules/tags/domain/dto/RequestTagDto";
import {
  ResponseAssetTagsSchema,
  ResponseReplaceAssetTagsSchema,
  ResponseTagFullSchema,
  ResponseTagListSchema,
  ResponseUpdateTagSchema,
} from "#src/modules/tags/domain/dto/ResponseTagDto";
import {
  ReplaceAssetTagsSchema,
  UpdateTagSchema,
} from "#src/modules/tags/domain/dto/UpdateTagDto";
import { CreateTagController } from "#src/modules/tags/http/controller/CreateTagController";
import { DeleteTagController } from "#src/modules/tags/http/controller/DeleteTagController";
import { ListAssetTagsController } from "#src/modules/tags/http/controller/ListAssetTagsController";
import { ListTagsController } from "#src/modules/tags/http/controller/ListTagsController";
import { ReplaceAssetTagsController } from "#src/modules/tags/http/controller/ReplaceAssetTagsController";
import { UpdateTagController } from "#src/modules/tags/http/controller/UpdateTagController";
import { TAGS_PERMISSIONS } from "#src/modules/tags/permissions/TagsPermissions";

export type TagsRouteControllers = {
  listTagsController: ListTagsController;
  createTagController: CreateTagController;
  updateTagController: UpdateTagController;
  deleteTagController: DeleteTagController;
  listAssetTagsController: ListAssetTagsController;
  replaceAssetTagsController: ReplaceAssetTagsController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Tags"];

const readErrorResponses = errorResponses(401, 403, 404);

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

export function registerTagsRoutes(
  app: FastifyInstance,
  controllers: TagsRouteControllers,
): void {
  app.get(
    "/campaigns/:campaignId/tags",
    {
      config: {
        permission: { key: TAGS_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "listTags",
        security,
        params: RequestTagsParamsSchema,
        querystring: RequestTagsQuerySchema,
        response: {
          200: ResponseTagListSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listTagsController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/tags",
    {
      config: {
        permission: { key: TAGS_PERMISSIONS.create },
      },
      schema: {
        tags,
        operationId: "createTag",
        security,
        params: RequestTagsParamsSchema,
        body: CreateTagSchema,
        response: {
          201: ResponseTagFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createTagController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/tags/:tagId",
    {
      config: {
        permission: { key: TAGS_PERMISSIONS.update },
      },
      schema: {
        tags,
        operationId: "updateTag",
        security,
        params: RequestTagItemParamsSchema,
        body: UpdateTagSchema,
        response: {
          200: ResponseUpdateTagSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateTagController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/tags/:tagId",
    {
      config: {
        permission: { key: TAGS_PERMISSIONS.delete },
      },
      schema: {
        tags,
        operationId: "deleteTag",
        security,
        params: RequestTagItemParamsSchema,
        querystring: RequestDeleteTagQuerySchema,
        response: {
          204: z.null(),
          400: errorResponseDto,
          ...readErrorResponses,
          409: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteTagController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/assets/:assetId/tags",
    {
      config: {
        permission: { key: TAGS_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "listAssetTags",
        security,
        params: RequestAssetTagsParamsSchema,
        response: {
          200: ResponseAssetTagsSchema,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listAssetTagsController.handle(request)),
  );

  app.put(
    "/campaigns/:campaignId/assets/:assetId/tags",
    {
      config: {
        permission: { key: TAGS_PERMISSIONS.assign },
      },
      schema: {
        tags,
        operationId: "replaceAssetTags",
        security,
        params: RequestAssetTagsParamsSchema,
        body: ReplaceAssetTagsSchema,
        response: {
          200: ResponseReplaceAssetTagsSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.replaceAssetTagsController.handle(request)),
  );
}
