import type { FastifyInstance } from "fastify";

import { errorResponseDto } from "#core/http/dto";
import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { SENSITIVE_ROUTE_RATE_LIMIT } from "#core/http/rateLimit";
import { ResponseAssetUsagesSchema } from "#src/modules/asset-links/index";
import { CloseSessionSchema } from "#src/modules/sessions/domain/dto/CloseSessionDto";
import { CreateSessionSchema } from "#src/modules/sessions/domain/dto/CreateSessionDto";
import { ResponseSessionReminderSchema } from "#src/modules/sessions/domain/dto/RemindSessionDto";
import {
  RequestSessionItemParamsSchema,
  RequestSessionsParamsSchema,
  RequestSessionsQuerySchema,
} from "#src/modules/sessions/domain/dto/RequestSessionDto";
import {
  ResponseSessionAnswerSchema,
  ResponseSessionFullSchema,
  ResponseSessionListSchema,
  ResponseSessionSchema,
  ResponseUpdateSessionSchema,
} from "#src/modules/sessions/domain/dto/ResponseSessionDto";
import {
  CancelSessionSchema,
  InviteSessionSchema,
  RespondSessionSchema,
  SessionLifecycleCommandSchema,
  UpdateSessionSchema,
} from "#src/modules/sessions/domain/dto/UpdateSessionDto";
import type { CancelSessionController } from "#src/modules/sessions/http/controller/CancelSessionController";
import type { CloseSessionController } from "#src/modules/sessions/http/controller/CloseSessionController";
import type { CreateSessionController } from "#src/modules/sessions/http/controller/CreateSessionController";
import type { DeleteSessionController } from "#src/modules/sessions/http/controller/DeleteSessionController";
import type { GetSessionCalendarController } from "#src/modules/sessions/http/controller/GetSessionCalendarController";
import type { GetSessionController } from "#src/modules/sessions/http/controller/GetSessionController";
import type { GetSessionUsagesController } from "#src/modules/sessions/http/controller/GetSessionUsagesController";
import type { InviteSessionController } from "#src/modules/sessions/http/controller/InviteSessionController";
import type { ListMySessionsController } from "#src/modules/sessions/http/controller/ListMySessionsController";
import { ResponseMySessionsSchema } from "#src/modules/sessions/domain/dto/ResponseMySessionsDto";
import type { ListSessionsController } from "#src/modules/sessions/http/controller/ListSessionsController";
import type { RemindSessionController } from "#src/modules/sessions/http/controller/RemindSessionController";
import type { RespondSessionController } from "#src/modules/sessions/http/controller/RespondSessionController";
import type { RestoreSessionController } from "#src/modules/sessions/http/controller/RestoreSessionController";
import type { UpdateSessionController } from "#src/modules/sessions/http/controller/UpdateSessionController";
import { SESSIONS_PERMISSIONS } from "#src/modules/sessions/permissions/SessionsPermissions";

type SessionsRouteControllers = {
  listMySessionsController: ListMySessionsController;
  cancelSessionController: CancelSessionController;
  closeSessionController: CloseSessionController;
  createSessionController: CreateSessionController;
  deleteSessionController: DeleteSessionController;
  getSessionCalendarController: GetSessionCalendarController;
  getSessionController: GetSessionController;
  getSessionUsagesController: GetSessionUsagesController;
  inviteSessionController: InviteSessionController;
  listSessionsController: ListSessionsController;
  remindSessionController: RemindSessionController;
  respondSessionController: RespondSessionController;
  restoreSessionController: RestoreSessionController;
  updateSessionController: UpdateSessionController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Sessions"];

const readErrorResponses = errorResponses(401, 403, 404);

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

export function registerSessionsRoutes(app: FastifyInstance, controllers: SessionsRouteControllers): void {
  app.get(
    "/me/sessions",
    {
      config: { cache: "private", permission: { key: SESSIONS_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "listMySessions",
        description:
          "Sessions across the viewer's active campaigns for the dashboard: those still to come (game master and editors also their drafts), soonest first, and per campaign when it is played next and was played last.",
        security,
        response: { 200: ResponseMySessionsSchema, ...errorResponses(401, 403) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listMySessionsController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/sessions",
    {
      config: {
        permission: { key: SESSIONS_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "listSessions",
        security,
        params: RequestSessionsParamsSchema,
        querystring: RequestSessionsQuerySchema,
        response: {
          200: ResponseSessionListSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listSessionsController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/sessions",
    {
      config: {
        permission: { key: SESSIONS_PERMISSIONS.create },
      },
      schema: {
        tags,
        operationId: "createSession",
        security,
        params: RequestSessionsParamsSchema,
        body: CreateSessionSchema,
        response: {
          201: ResponseSessionFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createSessionController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/sessions/:sessionId",
    {
      config: {
        permission: { key: SESSIONS_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "getSession",
        security,
        params: RequestSessionItemParamsSchema,
        response: {
          200: ResponseSessionSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getSessionController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/sessions/:sessionId",
    {
      config: {
        permission: { key: SESSIONS_PERMISSIONS.update },
      },
      schema: {
        tags,
        operationId: "updateSession",
        security,
        params: RequestSessionItemParamsSchema,
        body: UpdateSessionSchema,
        response: {
          200: ResponseUpdateSessionSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateSessionController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/sessions/:sessionId/invite",
    {
      config: {
        permission: { key: SESSIONS_PERMISSIONS.invite },
      },
      schema: {
        tags,
        operationId: "inviteSession",
        security,
        params: RequestSessionItemParamsSchema,
        body: InviteSessionSchema,
        response: {
          200: ResponseSessionFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.inviteSessionController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/sessions/:sessionId/cancel",
    {
      config: {
        permission: { key: SESSIONS_PERMISSIONS.invite },
      },
      schema: {
        tags,
        operationId: "cancelSession",
        security,
        params: RequestSessionItemParamsSchema,
        body: CancelSessionSchema,
        response: {
          200: ResponseSessionFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.cancelSessionController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/sessions/:sessionId/close",
    {
      config: {
        permission: { key: SESSIONS_PERMISSIONS.close },
      },
      schema: {
        tags,
        operationId: "closeSession",
        description: "Closes a session that took place: duration, who came, recap, protocol and whether the participants read it.",
        security,
        params: RequestSessionItemParamsSchema,
        body: CloseSessionSchema,
        response: {
          200: ResponseSessionFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.closeSessionController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/sessions/:sessionId/remind",
    {
      config: {
        permission: { key: SESSIONS_PERMISSIONS.invite },
        // Sends mail.
        rateLimit: SENSITIVE_ROUTE_RATE_LIMIT,
      },
      schema: {
        tags,
        operationId: "remindSession",
        description: "Reminds the participants who haven't answered (letter, push and mail as they chose).",
        security,
        params: RequestSessionItemParamsSchema,
        response: {
          200: ResponseSessionReminderSchema,
          ...errorResponses(401, 403, 404, 409),
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.remindSessionController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/sessions/:sessionId/calendar",
    {
      config: {
        permission: { key: SESSIONS_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
        cache: "private",
      },
      schema: {
        tags,
        operationId: "getSessionCalendar",
        description: "The session as iCalendar file (text/calendar) for every reader.",
        security,
        params: RequestSessionItemParamsSchema,
        response: readErrorResponses,
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getSessionCalendarController.handle(request)),
  );

  app.put(
    "/campaigns/:campaignId/sessions/:sessionId/response",
    {
      config: {
        permission: { key: SESSIONS_PERMISSIONS.respond, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "respondSession",
        security,
        params: RequestSessionItemParamsSchema,
        body: RespondSessionSchema,
        response: {
          200: ResponseSessionAnswerSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.respondSessionController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/sessions/:sessionId",
    {
      config: {
        permission: { key: SESSIONS_PERMISSIONS.delete },
      },
      schema: {
        tags,
        operationId: "deleteSession",
        security,
        params: RequestSessionItemParamsSchema,
        querystring: SessionLifecycleCommandSchema,
        response: {
          200: ResponseSessionFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteSessionController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/sessions/:sessionId/restore",
    {
      config: {
        permission: { key: SESSIONS_PERMISSIONS.restore },
      },
      schema: {
        tags,
        operationId: "restoreSession",
        security,
        params: RequestSessionItemParamsSchema,
        body: SessionLifecycleCommandSchema,
        response: {
          200: ResponseSessionFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.restoreSessionController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/sessions/:sessionId/usages",
    {
      config: {
        permission: { key: SESSIONS_PERMISSIONS.readUsages, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "getSessionUsages",
        security,
        params: RequestSessionItemParamsSchema,
        response: {
          200: ResponseAssetUsagesSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getSessionUsagesController.handle(request)),
  );
}
