import { z } from "zod";
import type { FastifyInstance } from "fastify";

import { errorResponseDto } from "#core/http/dto";
import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { ResponseAssetUsagesSchema } from "#src/modules/asset-links/index";
import { CreateStorylineSectionSchema } from "#src/modules/storylines/domain/dto/CreateStorylineSectionDto";
import { RequestStorylinesParamsSchema } from "#src/modules/storylines/domain/dto/RequestStorylineDto";
import {
  RequestStorylineSectionItemParamsSchema,
  RequestStorylineSectionsParamsSchema,
  RequestStorylineSectionsQuerySchema,
} from "#src/modules/storylines/domain/dto/RequestStorylineSectionDto";
import {
  ResponseStorylineSectionListSchema,
  ResponseStorylineSectionSchema,
  ResponseUpdateStorylineSectionSchema,
} from "#src/modules/storylines/domain/dto/ResponseStorylineSectionDto";
import { StorylineLifecycleCommandSchema } from "#src/modules/storylines/domain/dto/UpdateStorylineDto";
import { UpdateStorylineSectionSchema } from "#src/modules/storylines/domain/dto/UpdateStorylineSectionDto";
import type { ListStorylineSectionsController } from "#src/modules/storylines/http/controller/ListStorylineSectionsController";
import type { CreateStorylineSectionController } from "#src/modules/storylines/http/controller/CreateStorylineSectionController";
import type { GetStorylineSectionController } from "#src/modules/storylines/http/controller/GetStorylineSectionController";
import type { UpdateStorylineSectionController } from "#src/modules/storylines/http/controller/UpdateStorylineSectionController";
import type { DeleteStorylineSectionController } from "#src/modules/storylines/http/controller/DeleteStorylineSectionController";
import type { RestoreStorylineSectionController } from "#src/modules/storylines/http/controller/RestoreStorylineSectionController";
import type { PurgeStorylineSectionController } from "#src/modules/storylines/http/controller/PurgeStorylineSectionController";
import type { GetStorylineSectionUsagesController } from "#src/modules/storylines/http/controller/GetStorylineSectionUsagesController";
import { STORYLINES_PERMISSIONS } from "#src/modules/storylines/permissions/StorylinesPermissions";

type StorylineSectionsRouteControllers = {
  listStorylineSectionsController: ListStorylineSectionsController;
  createStorylineSectionController: CreateStorylineSectionController;
  getStorylineSectionController: GetStorylineSectionController;
  updateStorylineSectionController: UpdateStorylineSectionController;
  deleteStorylineSectionController: DeleteStorylineSectionController;
  restoreStorylineSectionController: RestoreStorylineSectionController;
  purgeStorylineSectionController: PurgeStorylineSectionController;
  getStorylineSectionUsagesController: GetStorylineSectionUsagesController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Storylines"];

const readErrorResponses = errorResponses(401, 403, 404);

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

/** Scenes of the storylines of a campaign; game masters and editors only (players get 404). */
export function registerStorylineSectionsRoutes(app: FastifyInstance, controllers: StorylineSectionsRouteControllers): void {
  app.get(
    "/campaigns/:campaignId/storylines/sections",
    {
      config: {
        permission: { key: STORYLINES_PERMISSIONS.read },
      },
      schema: {
        tags,
        operationId: "listStorylineSections",
        security,
        params: RequestStorylinesParamsSchema,
        querystring: RequestStorylineSectionsQuerySchema,
        response: {
          200: ResponseStorylineSectionListSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listStorylineSectionsController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/storylines/:storylineId/sections",
    {
      config: {
        permission: { key: STORYLINES_PERMISSIONS.create },
      },
      schema: {
        tags,
        operationId: "createStorylineSection",
        security,
        params: RequestStorylineSectionsParamsSchema,
        body: CreateStorylineSectionSchema,
        response: {
          201: ResponseStorylineSectionSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createStorylineSectionController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/storylines/:storylineId/sections/:sectionId",
    {
      config: {
        permission: { key: STORYLINES_PERMISSIONS.read },
      },
      schema: {
        tags,
        operationId: "getStorylineSection",
        security,
        params: RequestStorylineSectionItemParamsSchema,
        response: {
          200: ResponseStorylineSectionSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getStorylineSectionController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/storylines/:storylineId/sections/:sectionId",
    {
      config: {
        permission: { key: STORYLINES_PERMISSIONS.update },
      },
      schema: {
        tags,
        operationId: "updateStorylineSection",
        security,
        params: RequestStorylineSectionItemParamsSchema,
        body: UpdateStorylineSectionSchema,
        response: {
          200: ResponseUpdateStorylineSectionSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateStorylineSectionController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/storylines/:storylineId/sections/:sectionId",
    {
      config: {
        permission: { key: STORYLINES_PERMISSIONS.delete },
      },
      schema: {
        tags,
        operationId: "deleteStorylineSection",
        security,
        params: RequestStorylineSectionItemParamsSchema,
        querystring: StorylineLifecycleCommandSchema,
        response: {
          200: ResponseStorylineSectionSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteStorylineSectionController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/storylines/:storylineId/sections/:sectionId/restore",
    {
      config: {
        permission: { key: STORYLINES_PERMISSIONS.restore },
      },
      schema: {
        tags,
        operationId: "restoreStorylineSection",
        security,
        params: RequestStorylineSectionItemParamsSchema,
        body: StorylineLifecycleCommandSchema,
        response: {
          200: ResponseStorylineSectionSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.restoreStorylineSectionController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/storylines/:storylineId/sections/:sectionId/purge",
    {
      config: {
        permission: { key: STORYLINES_PERMISSIONS.purgeSection },
      },
      schema: {
        tags,
        operationId: "purgeStorylineSection",
        security,
        params: RequestStorylineSectionItemParamsSchema,
        body: StorylineLifecycleCommandSchema,
        response: {
          204: z.null(),
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.purgeStorylineSectionController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/storylines/:storylineId/sections/:sectionId/usages",
    {
      config: {
        permission: { key: STORYLINES_PERMISSIONS.readUsages },
      },
      schema: {
        tags,
        operationId: "getStorylineSectionUsages",
        security,
        params: RequestStorylineSectionItemParamsSchema,
        response: {
          200: ResponseAssetUsagesSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getStorylineSectionUsagesController.handle(request)),
  );
}
