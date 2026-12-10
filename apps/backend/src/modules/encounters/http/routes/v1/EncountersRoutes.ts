import type { FastifyInstance } from "fastify";

import { errorResponseDto } from "#core/http/dto";
import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { ResponseAssetUsagesSchema } from "#src/modules/asset-links/index";
import { CreateEncounterSchema, DuplicateEncounterSchema } from "#src/modules/encounters/domain/dto/CreateEncounterDto";
import {
  RequestEncounterItemParamsSchema,
  RequestEncountersParamsSchema,
  RequestEncountersQuerySchema,
} from "#src/modules/encounters/domain/dto/RequestEncounterDto";
import {
  ResponseEncounterFullSchema,
  ResponseEncounterListSchema,
  ResponseEncounterSchema,
  ResponseEncounterStateSchema,
  ResponseUpdateEncounterSchema,
} from "#src/modules/encounters/domain/dto/ResponseEncounterDto";
import {
  ChangeEncounterStateSchema,
  EncounterLifecycleCommandSchema,
  UpdateEncounterSchema,
} from "#src/modules/encounters/domain/dto/UpdateEncounterDto";
import type { ChangeEncounterStateController } from "#src/modules/encounters/http/controller/ChangeEncounterStateController";
import type { CreateEncounterController } from "#src/modules/encounters/http/controller/CreateEncounterController";
import type { DuplicateEncounterController } from "#src/modules/encounters/http/controller/DuplicateEncounterController";
import type { DeleteEncounterController } from "#src/modules/encounters/http/controller/DeleteEncounterController";
import type { GetEncounterController } from "#src/modules/encounters/http/controller/GetEncounterController";
import type { GetEncounterUsagesController } from "#src/modules/encounters/http/controller/GetEncounterUsagesController";
import type { ListEncountersController } from "#src/modules/encounters/http/controller/ListEncountersController";
import type { RestoreEncounterController } from "#src/modules/encounters/http/controller/RestoreEncounterController";
import type { UpdateEncounterController } from "#src/modules/encounters/http/controller/UpdateEncounterController";
import { ENCOUNTERS_PERMISSIONS } from "#src/modules/encounters/permissions/EncountersPermissions";

type EncountersRouteControllers = {
  listEncountersController: ListEncountersController;
  createEncounterController: CreateEncounterController;
  getEncounterController: GetEncounterController;
  updateEncounterController: UpdateEncounterController;
  deleteEncounterController: DeleteEncounterController;
  restoreEncounterController: RestoreEncounterController;
  getEncounterUsagesController: GetEncounterUsagesController;
  changeEncounterStateController: ChangeEncounterStateController;
  duplicateEncounterController: DuplicateEncounterController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Encounters"];

const readErrorResponses = errorResponses(401, 403, 404);

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

export function registerEncountersRoutes(app: FastifyInstance, controllers: EncountersRouteControllers): void {
  app.get(
    "/campaigns/:campaignId/encounters",
    {
      config: {
        permission: { key: ENCOUNTERS_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "listEncounters",
        security,
        params: RequestEncountersParamsSchema,
        querystring: RequestEncountersQuerySchema,
        response: {
          200: ResponseEncounterListSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listEncountersController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/encounters",
    {
      config: {
        permission: { key: ENCOUNTERS_PERMISSIONS.create },
      },
      schema: {
        tags,
        operationId: "createEncounter",
        security,
        params: RequestEncountersParamsSchema,
        body: CreateEncounterSchema,
        response: {
          201: ResponseEncounterFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createEncounterController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/encounters/:encounterId",
    {
      config: {
        permission: { key: ENCOUNTERS_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "getEncounter",
        security,
        params: RequestEncounterItemParamsSchema,
        response: {
          200: ResponseEncounterSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getEncounterController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/encounters/:encounterId",
    {
      config: {
        permission: { key: ENCOUNTERS_PERMISSIONS.update },
      },
      schema: {
        tags,
        operationId: "updateEncounter",
        security,
        params: RequestEncounterItemParamsSchema,
        body: UpdateEncounterSchema,
        response: {
          200: ResponseUpdateEncounterSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateEncounterController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/encounters/:encounterId/state",
    {
      config: {
        permission: { key: ENCOUNTERS_PERMISSIONS.changeState },
      },
      schema: {
        tags,
        operationId: "changeEncounterState",
        security,
        params: RequestEncounterItemParamsSchema,
        body: ChangeEncounterStateSchema,
        response: {
          200: ResponseEncounterStateSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.changeEncounterStateController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/encounters/:encounterId/duplicate",
    {
      config: {
        permission: { key: ENCOUNTERS_PERMISSIONS.create },
      },
      schema: {
        tags,
        operationId: "duplicateEncounter",
        security,
        params: RequestEncounterItemParamsSchema,
        body: DuplicateEncounterSchema.optional(),
        response: {
          201: ResponseEncounterFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.duplicateEncounterController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/encounters/:encounterId",
    {
      config: {
        permission: { key: ENCOUNTERS_PERMISSIONS.delete },
      },
      schema: {
        tags,
        operationId: "deleteEncounter",
        security,
        params: RequestEncounterItemParamsSchema,
        querystring: EncounterLifecycleCommandSchema,
        response: {
          200: ResponseEncounterFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteEncounterController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/encounters/:encounterId/restore",
    {
      config: {
        permission: { key: ENCOUNTERS_PERMISSIONS.restore },
      },
      schema: {
        tags,
        operationId: "restoreEncounter",
        security,
        params: RequestEncounterItemParamsSchema,
        body: EncounterLifecycleCommandSchema,
        response: {
          200: ResponseEncounterFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.restoreEncounterController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/encounters/:encounterId/usages",
    {
      config: {
        permission: { key: ENCOUNTERS_PERMISSIONS.readUsages, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "getEncounterUsages",
        security,
        params: RequestEncounterItemParamsSchema,
        response: {
          200: ResponseAssetUsagesSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getEncounterUsagesController.handle(request)),
  );
}
