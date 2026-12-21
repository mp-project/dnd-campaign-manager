import type { FastifyInstance } from "fastify";

import { errorResponseDto } from "#core/http/dto";
import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { ResponseAssetUsagesSchema } from "#src/modules/asset-links/index";
import { CreateQuestSchema } from "#src/modules/quests/domain/dto/CreateQuestDto";
import {
  RequestQuestItemParamsSchema,
  RequestQuestsParamsSchema,
  RequestQuestsQuerySchema,
} from "#src/modules/quests/domain/dto/RequestQuestDto";
import {
  ResponseQuestFullSchema,
  ResponseQuestListSchema,
  ResponseQuestSchema,
  ResponseQuestStateSchema,
  ResponseUpdateQuestSchema,
} from "#src/modules/quests/domain/dto/ResponseQuestDto";
import {
  ChangeQuestStateSchema,
  QuestLifecycleCommandSchema,
  RerunQuestSchema,
  UpdateQuestSchema,
} from "#src/modules/quests/domain/dto/UpdateQuestDto";
import type { ChangeQuestStateController } from "#src/modules/quests/http/controller/ChangeQuestStateController";
import type { RerunQuestController } from "#src/modules/quests/http/controller/RerunQuestController";
import type { CreateQuestController } from "#src/modules/quests/http/controller/CreateQuestController";
import type { DeleteQuestController } from "#src/modules/quests/http/controller/DeleteQuestController";
import type { GetQuestController } from "#src/modules/quests/http/controller/GetQuestController";
import type { GetQuestUsagesController } from "#src/modules/quests/http/controller/GetQuestUsagesController";
import type { ListQuestsController } from "#src/modules/quests/http/controller/ListQuestsController";
import type { RestoreQuestController } from "#src/modules/quests/http/controller/RestoreQuestController";
import type { UpdateQuestController } from "#src/modules/quests/http/controller/UpdateQuestController";
import { QUESTS_PERMISSIONS } from "#src/modules/quests/permissions/QuestsPermissions";

type QuestsRouteControllers = {
  listQuestsController: ListQuestsController;
  createQuestController: CreateQuestController;
  getQuestController: GetQuestController;
  updateQuestController: UpdateQuestController;
  deleteQuestController: DeleteQuestController;
  restoreQuestController: RestoreQuestController;
  getQuestUsagesController: GetQuestUsagesController;
  changeQuestStateController: ChangeQuestStateController;
  rerunQuestController: RerunQuestController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Quests"];

const readErrorResponses = errorResponses(401, 403, 404);

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

export function registerQuestsRoutes(app: FastifyInstance, controllers: QuestsRouteControllers): void {
  app.get(
    "/campaigns/:campaignId/quests",
    {
      config: {
        permission: { key: QUESTS_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "listQuests",
        security,
        params: RequestQuestsParamsSchema,
        querystring: RequestQuestsQuerySchema,
        response: {
          200: ResponseQuestListSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listQuestsController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/quests",
    {
      config: {
        permission: { key: QUESTS_PERMISSIONS.create },
      },
      schema: {
        tags,
        operationId: "createQuest",
        security,
        params: RequestQuestsParamsSchema,
        body: CreateQuestSchema,
        response: {
          201: ResponseQuestFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createQuestController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/quests/:questId",
    {
      config: {
        permission: { key: QUESTS_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "getQuest",
        security,
        params: RequestQuestItemParamsSchema,
        response: {
          200: ResponseQuestSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getQuestController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/quests/:questId",
    {
      config: {
        permission: { key: QUESTS_PERMISSIONS.update },
      },
      schema: {
        tags,
        operationId: "updateQuest",
        security,
        params: RequestQuestItemParamsSchema,
        body: UpdateQuestSchema,
        response: {
          200: ResponseUpdateQuestSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateQuestController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/quests/:questId/state",
    {
      config: {
        permission: { key: QUESTS_PERMISSIONS.changeState },
      },
      schema: {
        tags,
        operationId: "changeQuestState",
        security,
        params: RequestQuestItemParamsSchema,
        body: ChangeQuestStateSchema,
        response: {
          200: ResponseQuestStateSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.changeQuestStateController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/quests/:questId/rerun",
    {
      config: {
        permission: { key: QUESTS_PERMISSIONS.changeState },
      },
      schema: {
        tags,
        operationId: "rerunQuest",
        security,
        params: RequestQuestItemParamsSchema,
        body: RerunQuestSchema,
        response: {
          200: ResponseQuestFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.rerunQuestController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/quests/:questId",
    {
      config: {
        permission: { key: QUESTS_PERMISSIONS.delete },
      },
      schema: {
        tags,
        operationId: "deleteQuest",
        security,
        params: RequestQuestItemParamsSchema,
        querystring: QuestLifecycleCommandSchema,
        response: {
          200: ResponseQuestFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteQuestController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/quests/:questId/restore",
    {
      config: {
        permission: { key: QUESTS_PERMISSIONS.restore },
      },
      schema: {
        tags,
        operationId: "restoreQuest",
        security,
        params: RequestQuestItemParamsSchema,
        body: QuestLifecycleCommandSchema,
        response: {
          200: ResponseQuestFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.restoreQuestController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/quests/:questId/usages",
    {
      config: {
        permission: { key: QUESTS_PERMISSIONS.readUsages, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "getQuestUsages",
        security,
        params: RequestQuestItemParamsSchema,
        response: {
          200: ResponseAssetUsagesSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getQuestUsagesController.handle(request)),
  );
}
