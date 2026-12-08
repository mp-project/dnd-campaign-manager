import type { FastifyInstance } from "fastify";

import { errorResponseDto } from "#core/http/dto";
import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { ResponseAssetUsagesSchema } from "#src/modules/asset-links/index";
import { CreateNpcSchema } from "#src/modules/npcs/domain/dto/CreateNpcDto";
import {
  RequestNpcItemParamsSchema,
  RequestNpcsParamsSchema,
  RequestNpcsQuerySchema,
} from "#src/modules/npcs/domain/dto/RequestNpcDto";
import {
  ResponseNpcFullSchema,
  ResponseNpcListSchema,
  ResponseNpcSchema,
  ResponseUpdateNpcSchema,
} from "#src/modules/npcs/domain/dto/ResponseNpcDto";
import {
  NpcLifecycleCommandSchema,
  UpdateNpcSchema,
} from "#src/modules/npcs/domain/dto/UpdateNpcDto";
import type { CreateNpcController } from "#src/modules/npcs/http/controller/CreateNpcController";
import type { DeleteNpcController } from "#src/modules/npcs/http/controller/DeleteNpcController";
import type { GetNpcController } from "#src/modules/npcs/http/controller/GetNpcController";
import type { GetNpcUsagesController } from "#src/modules/npcs/http/controller/GetNpcUsagesController";
import type { ListNpcsController } from "#src/modules/npcs/http/controller/ListNpcsController";
import type { RestoreNpcController } from "#src/modules/npcs/http/controller/RestoreNpcController";
import type { UpdateNpcController } from "#src/modules/npcs/http/controller/UpdateNpcController";
import { NPCS_PERMISSIONS } from "#src/modules/npcs/permissions/NpcsPermissions";

type NpcsRouteControllers = {
  listNpcsController: ListNpcsController;
  createNpcController: CreateNpcController;
  getNpcController: GetNpcController;
  updateNpcController: UpdateNpcController;
  deleteNpcController: DeleteNpcController;
  restoreNpcController: RestoreNpcController;
  getNpcUsagesController: GetNpcUsagesController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Persons"];

const readErrorResponses = errorResponses(401, 403, 404);

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

export function registerNpcsRoutes(app: FastifyInstance, controllers: NpcsRouteControllers): void {
  app.get(
    "/campaigns/:campaignId/npcs",
    {
      config: {
        permission: { key: NPCS_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "listNpcs",
        security,
        params: RequestNpcsParamsSchema,
        querystring: RequestNpcsQuerySchema,
        response: {
          200: ResponseNpcListSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listNpcsController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/npcs",
    {
      config: {
        permission: { key: NPCS_PERMISSIONS.create },
      },
      schema: {
        tags,
        operationId: "createNpc",
        security,
        params: RequestNpcsParamsSchema,
        body: CreateNpcSchema,
        response: {
          201: ResponseNpcFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createNpcController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/npcs/:npcId",
    {
      config: {
        permission: { key: NPCS_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "getNpc",
        security,
        params: RequestNpcItemParamsSchema,
        response: {
          200: ResponseNpcSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getNpcController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/npcs/:npcId",
    {
      config: {
        permission: { key: NPCS_PERMISSIONS.update },
      },
      schema: {
        tags,
        operationId: "updateNpc",
        security,
        params: RequestNpcItemParamsSchema,
        body: UpdateNpcSchema,
        response: {
          200: ResponseUpdateNpcSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateNpcController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/npcs/:npcId",
    {
      config: {
        permission: { key: NPCS_PERMISSIONS.delete },
      },
      schema: {
        tags,
        operationId: "deleteNpc",
        security,
        params: RequestNpcItemParamsSchema,
        querystring: NpcLifecycleCommandSchema,
        response: {
          200: ResponseNpcFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteNpcController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/npcs/:npcId/restore",
    {
      config: {
        permission: { key: NPCS_PERMISSIONS.restore },
      },
      schema: {
        tags,
        operationId: "restoreNpc",
        security,
        params: RequestNpcItemParamsSchema,
        body: NpcLifecycleCommandSchema,
        response: {
          200: ResponseNpcFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.restoreNpcController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/npcs/:npcId/usages",
    {
      config: {
        permission: { key: NPCS_PERMISSIONS.readUsages, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "getNpcUsages",
        security,
        params: RequestNpcItemParamsSchema,
        response: {
          200: ResponseAssetUsagesSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getNpcUsagesController.handle(request)),
  );
}
