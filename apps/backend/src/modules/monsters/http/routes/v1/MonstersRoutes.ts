import type { FastifyInstance } from "fastify";

import { errorResponseDto } from "#core/http/dto";
import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { ResponseAssetUsagesSchema } from "#src/modules/asset-links/index";
import { CreateMonsterSchema, DuplicateMonsterSchema } from "#src/modules/monsters/domain/dto/CreateMonsterDto";
import {
  RequestMonsterItemParamsSchema,
  RequestMonstersParamsSchema,
  RequestMonstersQuerySchema,
} from "#src/modules/monsters/domain/dto/RequestMonsterDto";
import {
  ResponseMonsterFullSchema,
  ResponseMonsterListSchema,
  ResponseMonsterSchema,
  ResponseUpdateMonsterSchema,
} from "#src/modules/monsters/domain/dto/ResponseMonsterDto";
import {
  MonsterLifecycleCommandSchema,
  UpdateMonsterSchema,
} from "#src/modules/monsters/domain/dto/UpdateMonsterDto";
import type { CreateMonsterController } from "#src/modules/monsters/http/controller/CreateMonsterController";
import type { DuplicateMonsterController } from "#src/modules/monsters/http/controller/DuplicateMonsterController";
import type { DeleteMonsterController } from "#src/modules/monsters/http/controller/DeleteMonsterController";
import type { GetMonsterController } from "#src/modules/monsters/http/controller/GetMonsterController";
import type { GetMonsterUsagesController } from "#src/modules/monsters/http/controller/GetMonsterUsagesController";
import type { ListMonstersController } from "#src/modules/monsters/http/controller/ListMonstersController";
import type { RestoreMonsterController } from "#src/modules/monsters/http/controller/RestoreMonsterController";
import type { UpdateMonsterController } from "#src/modules/monsters/http/controller/UpdateMonsterController";
import { MONSTERS_PERMISSIONS } from "#src/modules/monsters/permissions/MonstersPermissions";

type MonstersRouteControllers = {
  listMonstersController: ListMonstersController;
  createMonsterController: CreateMonsterController;
  getMonsterController: GetMonsterController;
  updateMonsterController: UpdateMonsterController;
  deleteMonsterController: DeleteMonsterController;
  restoreMonsterController: RestoreMonsterController;
  duplicateMonsterController: DuplicateMonsterController;
  getMonsterUsagesController: GetMonsterUsagesController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Monsters"];

const readErrorResponses = errorResponses(401, 403, 404);

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

export function registerMonstersRoutes(app: FastifyInstance, controllers: MonstersRouteControllers): void {
  app.get(
    "/campaigns/:campaignId/monsters",
    {
      config: {
        permission: { key: MONSTERS_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "listMonsters",
        security,
        params: RequestMonstersParamsSchema,
        querystring: RequestMonstersQuerySchema,
        response: {
          200: ResponseMonsterListSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listMonstersController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/monsters",
    {
      config: {
        permission: { key: MONSTERS_PERMISSIONS.create },
      },
      schema: {
        tags,
        operationId: "createMonster",
        security,
        params: RequestMonstersParamsSchema,
        body: CreateMonsterSchema,
        response: {
          201: ResponseMonsterFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createMonsterController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/monsters/:monsterId",
    {
      config: {
        permission: { key: MONSTERS_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "getMonster",
        security,
        params: RequestMonsterItemParamsSchema,
        response: {
          200: ResponseMonsterSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getMonsterController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/monsters/:monsterId",
    {
      config: {
        permission: { key: MONSTERS_PERMISSIONS.update },
      },
      schema: {
        tags,
        operationId: "updateMonster",
        security,
        params: RequestMonsterItemParamsSchema,
        body: UpdateMonsterSchema,
        response: {
          200: ResponseUpdateMonsterSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateMonsterController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/monsters/:monsterId",
    {
      config: {
        permission: { key: MONSTERS_PERMISSIONS.delete },
      },
      schema: {
        tags,
        operationId: "deleteMonster",
        security,
        params: RequestMonsterItemParamsSchema,
        querystring: MonsterLifecycleCommandSchema,
        response: {
          200: ResponseMonsterFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteMonsterController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/monsters/:monsterId/restore",
    {
      config: {
        permission: { key: MONSTERS_PERMISSIONS.restore },
      },
      schema: {
        tags,
        operationId: "restoreMonster",
        security,
        params: RequestMonsterItemParamsSchema,
        body: MonsterLifecycleCommandSchema,
        response: {
          200: ResponseMonsterFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.restoreMonsterController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/monsters/:monsterId/duplicate",
    {
      config: {
        permission: { key: MONSTERS_PERMISSIONS.create },
      },
      schema: {
        tags,
        operationId: "duplicateMonster",
        security,
        params: RequestMonsterItemParamsSchema,
        body: DuplicateMonsterSchema.optional(),
        response: {
          201: ResponseMonsterFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.duplicateMonsterController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/monsters/:monsterId/usages",
    {
      config: {
        permission: { key: MONSTERS_PERMISSIONS.readUsages, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "getMonsterUsages",
        security,
        params: RequestMonsterItemParamsSchema,
        response: {
          200: ResponseAssetUsagesSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getMonsterUsagesController.handle(request)),
  );
}
