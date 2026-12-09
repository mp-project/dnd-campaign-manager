import type { FastifyInstance } from "fastify";

import { errorResponseDto } from "#core/http/dto";
import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { ResponseAssetUsagesSchema } from "#src/modules/asset-links/index";
import { CreateFactionSchema } from "#src/modules/factions/domain/dto/CreateFactionDto";
import {
  RequestFactionItemParamsSchema,
  RequestFactionsParamsSchema,
  RequestFactionsQuerySchema,
} from "#src/modules/factions/domain/dto/RequestFactionDto";
import {
  ResponseFactionFullSchema,
  ResponseFactionListSchema,
  ResponseFactionSchema,
  ResponseUpdateFactionSchema,
} from "#src/modules/factions/domain/dto/ResponseFactionDto";
import {
  FactionLifecycleCommandSchema,
  UpdateFactionSchema,
} from "#src/modules/factions/domain/dto/UpdateFactionDto";
import type { CreateFactionController } from "#src/modules/factions/http/controller/CreateFactionController";
import type { DeleteFactionController } from "#src/modules/factions/http/controller/DeleteFactionController";
import type { GetFactionController } from "#src/modules/factions/http/controller/GetFactionController";
import type { GetFactionUsagesController } from "#src/modules/factions/http/controller/GetFactionUsagesController";
import type { ListFactionsController } from "#src/modules/factions/http/controller/ListFactionsController";
import type { RestoreFactionController } from "#src/modules/factions/http/controller/RestoreFactionController";
import type { UpdateFactionController } from "#src/modules/factions/http/controller/UpdateFactionController";
import { FACTIONS_PERMISSIONS } from "#src/modules/factions/permissions/FactionsPermissions";

type FactionsRouteControllers = {
  listFactionsController: ListFactionsController;
  createFactionController: CreateFactionController;
  getFactionController: GetFactionController;
  updateFactionController: UpdateFactionController;
  deleteFactionController: DeleteFactionController;
  restoreFactionController: RestoreFactionController;
  getFactionUsagesController: GetFactionUsagesController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Factions"];

const readErrorResponses = errorResponses(401, 403, 404);

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

export function registerFactionsRoutes(app: FastifyInstance, controllers: FactionsRouteControllers): void {
  app.get(
    "/campaigns/:campaignId/factions",
    {
      config: {
        permission: { key: FACTIONS_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "listFactions",
        security,
        params: RequestFactionsParamsSchema,
        querystring: RequestFactionsQuerySchema,
        response: {
          200: ResponseFactionListSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listFactionsController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/factions",
    {
      config: {
        permission: { key: FACTIONS_PERMISSIONS.create },
      },
      schema: {
        tags,
        operationId: "createFaction",
        security,
        params: RequestFactionsParamsSchema,
        body: CreateFactionSchema,
        response: {
          201: ResponseFactionFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createFactionController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/factions/:factionId",
    {
      config: {
        permission: { key: FACTIONS_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "getFaction",
        security,
        params: RequestFactionItemParamsSchema,
        response: {
          200: ResponseFactionSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getFactionController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/factions/:factionId",
    {
      config: {
        permission: { key: FACTIONS_PERMISSIONS.update },
      },
      schema: {
        tags,
        operationId: "updateFaction",
        security,
        params: RequestFactionItemParamsSchema,
        body: UpdateFactionSchema,
        response: {
          200: ResponseUpdateFactionSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateFactionController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/factions/:factionId",
    {
      config: {
        permission: { key: FACTIONS_PERMISSIONS.delete },
      },
      schema: {
        tags,
        operationId: "deleteFaction",
        security,
        params: RequestFactionItemParamsSchema,
        querystring: FactionLifecycleCommandSchema,
        response: {
          200: ResponseFactionFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteFactionController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/factions/:factionId/restore",
    {
      config: {
        permission: { key: FACTIONS_PERMISSIONS.restore },
      },
      schema: {
        tags,
        operationId: "restoreFaction",
        security,
        params: RequestFactionItemParamsSchema,
        body: FactionLifecycleCommandSchema,
        response: {
          200: ResponseFactionFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.restoreFactionController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/factions/:factionId/usages",
    {
      config: {
        permission: { key: FACTIONS_PERMISSIONS.readUsages, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "getFactionUsages",
        security,
        params: RequestFactionItemParamsSchema,
        response: {
          200: ResponseAssetUsagesSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getFactionUsagesController.handle(request)),
  );
}
