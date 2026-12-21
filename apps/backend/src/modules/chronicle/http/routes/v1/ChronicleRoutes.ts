import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { CreateChronicleEntrySchema } from "#src/modules/chronicle/domain/dto/CreateChronicleEntryDto";
import {
  RequestChronicleEntryParamsSchema,
  RequestChronicleParamsSchema,
  RequestChronicleQuerySchema,
} from "#src/modules/chronicle/domain/dto/RequestChronicleEntryDto";
import {
  ResponseChronicleEntrySchema,
  ResponseChronicleListSchema,
} from "#src/modules/chronicle/domain/dto/ResponseChronicleEntryDto";
import {
  DeleteChronicleEntrySchema,
  UpdateChronicleEntrySchema,
} from "#src/modules/chronicle/domain/dto/UpdateChronicleEntryDto";
import type { CreateChronicleEntryController } from "#src/modules/chronicle/http/controller/CreateChronicleEntryController";
import type { DeleteChronicleEntryController } from "#src/modules/chronicle/http/controller/DeleteChronicleEntryController";
import type { ListChronicleController } from "#src/modules/chronicle/http/controller/ListChronicleController";
import type { UpdateChronicleEntryController } from "#src/modules/chronicle/http/controller/UpdateChronicleEntryController";
import { CHRONICLE_PERMISSIONS } from "#src/modules/chronicle/permissions/ChroniclePermissions";

type ChronicleRouteControllers = {
  listChronicleController: ListChronicleController;
  createChronicleEntryController: CreateChronicleEntryController;
  updateChronicleEntryController: UpdateChronicleEntryController;
  deleteChronicleEntryController: DeleteChronicleEntryController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Chronicle"];

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

/** The chronicle of a campaign: every member reads, game master and editors write. */
export function registerChronicleRoutes(app: FastifyInstance, controllers: ChronicleRouteControllers): void {
  app.get(
    "/campaigns/:campaignId/chronicle",
    {
      config: { permission: { key: CHRONICLE_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "listChronicle",
        description:
          "Entries newest first, a page at a time. Players get the entries shown to them whose content they read.",
        security,
        params: RequestChronicleParamsSchema,
        querystring: RequestChronicleQuerySchema,
        response: {
          200: ResponseChronicleListSchema,
          ...errorResponses(400, 401, 403, 404),
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listChronicleController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/chronicle",
    {
      config: { permission: { key: CHRONICLE_PERMISSIONS.write } },
      schema: {
        tags,
        operationId: "createChronicleEntry",
        description:
          "Writes an entry. Without `sessionId` it belongs to the session of its time; 409 `sessionMissing`, `subjectMissing`, `notMember`.",
        security,
        params: RequestChronicleParamsSchema,
        body: CreateChronicleEntrySchema,
        response: {
          201: ResponseChronicleEntrySchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createChronicleEntryController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/chronicle/:entryId",
    {
      config: { permission: { key: CHRONICLE_PERMISSIONS.write } },
      schema: {
        tags,
        operationId: "updateChronicleEntry",
        description:
          "Changes an entry at `expectedVersion` (412 otherwise). A recorded entry changes only session, readers and thread (409 `recorded`); `resolved` needs an open thread (409 `notThread`).",
        security,
        params: RequestChronicleEntryParamsSchema,
        body: UpdateChronicleEntrySchema,
        response: {
          200: ResponseChronicleEntrySchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateChronicleEntryController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/chronicle/:entryId",
    {
      config: { permission: { key: CHRONICLE_PERMISSIONS.write } },
      schema: {
        tags,
        operationId: "deleteChronicleEntry",
        description: "Deletes an entry for good at `expectedVersion` (412 otherwise).",
        security,
        params: RequestChronicleEntryParamsSchema,
        querystring: DeleteChronicleEntrySchema,
        response: {
          204: z.null(),
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteChronicleEntryController.handle(request)),
  );
}
