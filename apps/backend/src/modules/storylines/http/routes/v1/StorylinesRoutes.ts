import type { FastifyInstance } from "fastify";

import { errorResponseDto } from "#core/http/dto";
import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { ResponseAssetUsagesSchema } from "#src/modules/asset-links/index";
import { CreateStorylineSchema } from "#src/modules/storylines/domain/dto/CreateStorylineDto";
import {
  RequestStorylineItemParamsSchema,
  RequestStorylinesParamsSchema,
  RequestStorylinesQuerySchema,
} from "#src/modules/storylines/domain/dto/RequestStorylineDto";
import {
  ResponseStorylineListSchema,
  ResponseStorylinePositionsSchema,
  ResponseStorylineSchema,
  ResponseUpdateStorylineSchema,
} from "#src/modules/storylines/domain/dto/ResponseStorylineDto";
import { SaveStorylinePositionsSchema } from "#src/modules/storylines/domain/dto/SaveStorylinePositionsDto";
import { StorylineLifecycleCommandSchema, UpdateStorylineSchema } from "#src/modules/storylines/domain/dto/UpdateStorylineDto";
import type { ListStorylinesController } from "#src/modules/storylines/http/controller/ListStorylinesController";
import type { CreateStorylineController } from "#src/modules/storylines/http/controller/CreateStorylineController";
import type { GetStorylineController } from "#src/modules/storylines/http/controller/GetStorylineController";
import type { UpdateStorylineController } from "#src/modules/storylines/http/controller/UpdateStorylineController";
import type { DeleteStorylineController } from "#src/modules/storylines/http/controller/DeleteStorylineController";
import type { RestoreStorylineController } from "#src/modules/storylines/http/controller/RestoreStorylineController";
import type { GetStorylineUsagesController } from "#src/modules/storylines/http/controller/GetStorylineUsagesController";
import type { SaveStorylinePositionsController } from "#src/modules/storylines/http/controller/SaveStorylinePositionsController";
import { STORYLINES_PERMISSIONS } from "#src/modules/storylines/permissions/StorylinesPermissions";

type StorylinesRouteControllers = {
  listStorylinesController: ListStorylinesController;
  createStorylineController: CreateStorylineController;
  getStorylineController: GetStorylineController;
  updateStorylineController: UpdateStorylineController;
  deleteStorylineController: DeleteStorylineController;
  restoreStorylineController: RestoreStorylineController;
  getStorylineUsagesController: GetStorylineUsagesController;
  saveStorylinePositionsController: SaveStorylinePositionsController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Storylines"];

const readErrorResponses = errorResponses(401, 403, 404);

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

/** Storylines of a campaign; game masters and editors only (players get 404). */
export function registerStorylinesRoutes(app: FastifyInstance, controllers: StorylinesRouteControllers): void {
  app.get(
    "/campaigns/:campaignId/storylines",
    {
      config: {
        permission: { key: STORYLINES_PERMISSIONS.read },
      },
      schema: {
        tags,
        operationId: "listStorylines",
        security,
        params: RequestStorylinesParamsSchema,
        querystring: RequestStorylinesQuerySchema,
        response: {
          200: ResponseStorylineListSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listStorylinesController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/storylines",
    {
      config: {
        permission: { key: STORYLINES_PERMISSIONS.create },
      },
      schema: {
        tags,
        operationId: "createStoryline",
        security,
        params: RequestStorylinesParamsSchema,
        body: CreateStorylineSchema,
        response: {
          201: ResponseStorylineSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createStorylineController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/storylines/:storylineId",
    {
      config: {
        permission: { key: STORYLINES_PERMISSIONS.read },
      },
      schema: {
        tags,
        operationId: "getStoryline",
        security,
        params: RequestStorylineItemParamsSchema,
        response: {
          200: ResponseStorylineSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getStorylineController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/storylines/:storylineId",
    {
      config: {
        permission: { key: STORYLINES_PERMISSIONS.update },
      },
      schema: {
        tags,
        operationId: "updateStoryline",
        security,
        params: RequestStorylineItemParamsSchema,
        body: UpdateStorylineSchema,
        response: {
          200: ResponseUpdateStorylineSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateStorylineController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/storylines/:storylineId",
    {
      config: {
        permission: { key: STORYLINES_PERMISSIONS.delete },
      },
      schema: {
        tags,
        operationId: "deleteStoryline",
        security,
        params: RequestStorylineItemParamsSchema,
        querystring: StorylineLifecycleCommandSchema,
        response: {
          200: ResponseStorylineSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteStorylineController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/storylines/:storylineId/restore",
    {
      config: {
        permission: { key: STORYLINES_PERMISSIONS.restore },
      },
      schema: {
        tags,
        operationId: "restoreStoryline",
        security,
        params: RequestStorylineItemParamsSchema,
        body: StorylineLifecycleCommandSchema,
        response: {
          200: ResponseStorylineSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.restoreStorylineController.handle(request)),
  );

  app.put(
    "/campaigns/:campaignId/storylines/:storylineId/positions",
    {
      config: {
        permission: { key: STORYLINES_PERMISSIONS.update },
      },
      schema: {
        tags,
        operationId: "saveStorylinePositions",
        description:
          "Stores where scenes of the storyline lie on one canvas (`BOARD` or `FOCUS`). Layout only: no versions, the last write wins, scenes left out keep their place. Scenes of other storylines are 404, an archived storyline is 409. Answers the positions on every canvas.",
        security,
        params: RequestStorylineItemParamsSchema,
        body: SaveStorylinePositionsSchema,
        response: {
          200: ResponseStorylinePositionsSchema,
          ...errorResponses(400, 401, 403, 404, 409),
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.saveStorylinePositionsController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/storylines/:storylineId/usages",
    {
      config: {
        permission: { key: STORYLINES_PERMISSIONS.readUsages },
      },
      schema: {
        tags,
        operationId: "getStorylineUsages",
        security,
        params: RequestStorylineItemParamsSchema,
        response: {
          200: ResponseAssetUsagesSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getStorylineUsagesController.handle(request)),
  );
}
