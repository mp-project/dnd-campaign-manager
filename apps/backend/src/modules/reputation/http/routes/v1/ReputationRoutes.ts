import type { FastifyInstance } from "fastify";

import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { AdjustReputationSchema, ReverseReputationEntrySchema } from "#src/modules/reputation/domain/dto/AdjustReputationDto";
import { CreateReputationAccountSchema } from "#src/modules/reputation/domain/dto/CreateReputationAccountDto";
import {
  RequestReputationAccountParamsSchema,
  RequestReputationAccountsQuerySchema,
  RequestReputationEntriesQuerySchema,
  RequestReputationEntryParamsSchema,
  RequestReputationParamsSchema,
} from "#src/modules/reputation/domain/dto/RequestReputationDto";
import {
  ResponseReputationAccountDetailSchema,
  ResponseReputationAccountListSchema,
  ResponseReputationEntryListSchema,
} from "#src/modules/reputation/domain/dto/ResponseReputationDto";
import type { AdjustReputationController } from "#src/modules/reputation/http/controller/AdjustReputationController";
import type { CreateReputationAccountController } from "#src/modules/reputation/http/controller/CreateReputationAccountController";
import type { GetReputationAccountController } from "#src/modules/reputation/http/controller/GetReputationAccountController";
import type { ListRecentReputationEntriesController } from "#src/modules/reputation/http/controller/ListRecentReputationEntriesController";
import type { ListReputationAccountsController } from "#src/modules/reputation/http/controller/ListReputationAccountsController";
import type { ReverseReputationEntryController } from "#src/modules/reputation/http/controller/ReverseReputationEntryController";
import { REPUTATION_PERMISSIONS } from "#src/modules/reputation/permissions/ReputationPermissions";

type ReputationRouteControllers = {
  adjustReputationController: AdjustReputationController;
  createReputationAccountController: CreateReputationAccountController;
  getReputationAccountController: GetReputationAccountController;
  listRecentReputationEntriesController: ListRecentReputationEntriesController;
  listReputationAccountsController: ListReputationAccountsController;
  reverseReputationEntryController: ReverseReputationEntryController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Reputation"];

const readErrorResponses = errorResponses(400, 401, 403, 404);
const writeErrorResponses = errorResponses(400, 401, 403, 404, 409);

export function registerReputationRoutes(app: FastifyInstance, controllers: ReputationRouteControllers): void {
  app.get(
    "/campaigns/:campaignId/reputation/accounts",
    {
      config: { permission: { key: REPUTATION_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "listReputationAccounts",
        description: "The group's reputation accounts of the campaign (game master and editors; 404 while the campaign keeps no reputation)",
        security,
        params: RequestReputationParamsSchema,
        querystring: RequestReputationAccountsQuerySchema,
        response: {
          200: ResponseReputationAccountListSchema,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listReputationAccountsController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/reputation/accounts",
    {
      config: { permission: { key: REPUTATION_PERMISSIONS.change } },
      schema: {
        tags,
        operationId: "createReputationAccount",
        description: "Opens an account for a faction, person or world/region place, optionally with a start value",
        security,
        params: RequestReputationParamsSchema,
        body: CreateReputationAccountSchema,
        response: {
          201: ResponseReputationAccountDetailSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createReputationAccountController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/reputation/accounts/:accountId",
    {
      config: { permission: { key: REPUTATION_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "getReputationAccount",
        description: "One account with every change, newest first",
        security,
        params: RequestReputationAccountParamsSchema,
        response: {
          200: ResponseReputationAccountDetailSchema,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getReputationAccountController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/reputation/accounts/:accountId/adjust",
    {
      config: { permission: { key: REPUTATION_PERMISSIONS.change } },
      schema: {
        tags,
        operationId: "adjustReputation",
        description: "Changes the reputation by hand, always with a note; points stay between -100 and 100",
        security,
        params: RequestReputationAccountParamsSchema,
        body: AdjustReputationSchema,
        response: {
          200: ResponseReputationAccountDetailSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.adjustReputationController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/reputation/accounts/:accountId/entries/:entryId/reverse",
    {
      config: { permission: { key: REPUTATION_PERMISSIONS.change } },
      schema: {
        tags,
        operationId: "reverseReputationEntry",
        description: "Takes a change back with the opposite change; the change stays in the list, marked",
        security,
        params: RequestReputationEntryParamsSchema,
        body: ReverseReputationEntrySchema,
        response: {
          200: ResponseReputationAccountDetailSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.reverseReputationEntryController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/reputation/entries",
    {
      config: { permission: { key: REPUTATION_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "listRecentReputationEntries",
        description: "The newest changes of the campaign's accounts",
        security,
        params: RequestReputationParamsSchema,
        querystring: RequestReputationEntriesQuerySchema,
        response: {
          200: ResponseReputationEntryListSchema,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listRecentReputationEntriesController.handle(request)),
  );
}
