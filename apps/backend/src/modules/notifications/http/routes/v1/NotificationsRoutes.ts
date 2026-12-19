import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { errorResponseDto } from "#core/http/dto";
import { sendHttpResponse } from "#core/http/httpResponse";
import {
  RequestNotificationParamsSchema,
  RequestNotificationsQuerySchema,
} from "#src/modules/notifications/domain/dto/RequestNotificationDto";
import {
  ResponseNotificationListSchema,
  ResponseNotificationSchema,
  ResponseUnreadNotificationCountSchema,
} from "#src/modules/notifications/domain/dto/ResponseNotificationDto";
import type { ArchiveNotificationController } from "#src/modules/notifications/http/controller/ArchiveNotificationController";
import type { CountUnreadNotificationsController } from "#src/modules/notifications/http/controller/CountUnreadNotificationsController";
import type { DeleteNotificationController } from "#src/modules/notifications/http/controller/DeleteNotificationController";
import type { ListNotificationsController } from "#src/modules/notifications/http/controller/ListNotificationsController";
import type { ReadAllNotificationsController } from "#src/modules/notifications/http/controller/ReadAllNotificationsController";
import type { ReadNotificationController } from "#src/modules/notifications/http/controller/ReadNotificationController";
import type { RestoreNotificationController } from "#src/modules/notifications/http/controller/RestoreNotificationController";
import type { GetPushTokenController } from "#src/modules/notifications/http/controller/GetPushTokenController";
import { ResponsePushTokenSchema } from "#src/modules/notifications/domain/dto/PushTokenDto";
import { NOTIFICATIONS_PERMISSIONS } from "#src/modules/notifications/permissions/NotificationsPermissions";

type NotificationsRouteControllers = {
  listNotificationsController: ListNotificationsController;
  countUnreadNotificationsController: CountUnreadNotificationsController;
  readAllNotificationsController: ReadAllNotificationsController;
  readNotificationController: ReadNotificationController;
  archiveNotificationController: ArchiveNotificationController;
  restoreNotificationController: RestoreNotificationController;
  deleteNotificationController: DeleteNotificationController;
  getPushTokenController: GetPushTokenController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Notifications"];

const errorResponses = {
  400: errorResponseDto,
  401: errorResponseDto,
  403: errorResponseDto,
  404: errorResponseDto,
} as const;

export function registerNotificationsRoutes(
  app: FastifyInstance,
  controllers: NotificationsRouteControllers,
): void {
  app.get(
    "/me/notifications",
    {
      config: { cache: "private", permission: { key: NOTIFICATIONS_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "listMyNotifications",
        security,
        querystring: RequestNotificationsQuerySchema,
        response: { 200: ResponseNotificationListSchema, ...errorResponses },
      },
    },
    async (request, reply) =>
      sendHttpResponse(reply, await controllers.listNotificationsController.handle(request)),
  );

  app.get(
    "/me/notifications/unread-count",
    {
      config: { cache: "private", permission: { key: NOTIFICATIONS_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "countMyUnreadNotifications",
        security,
        response: { 200: ResponseUnreadNotificationCountSchema, ...errorResponses },
      },
    },
    async (request, reply) =>
      sendHttpResponse(reply, await controllers.countUnreadNotificationsController.handle(request)),
  );

  app.get(
    "/me/notifications/push-token",
    {
      config: { cache: "private", permission: { key: NOTIFICATIONS_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "getMyPushToken",
        description:
          "Beams token that links this browser's device to the signed-in account; 503 (`pushNotConfigured`) without push settings.",
        security,
        response: { 200: ResponsePushTokenSchema, ...errorResponses, 503: errorResponseDto },
      },
    },
    async (request, reply) =>
      sendHttpResponse(reply, await controllers.getPushTokenController.handle(request)),
  );

  app.post(
    "/me/notifications/read",
    {
      config: { permission: { key: NOTIFICATIONS_PERMISSIONS.update } },
      schema: {
        tags,
        operationId: "readAllMyNotifications",
        description: "Marks every unread letter that isn't archived read; answers what is unread now.",
        security,
        response: { 200: ResponseUnreadNotificationCountSchema, ...errorResponses },
      },
    },
    async (request, reply) =>
      sendHttpResponse(reply, await controllers.readAllNotificationsController.handle(request)),
  );

  for (const [action, operationId, controller] of [
    ["read", "readMyNotification", controllers.readNotificationController],
    ["archive", "archiveMyNotification", controllers.archiveNotificationController],
    ["restore", "restoreMyNotification", controllers.restoreNotificationController],
  ] as const) {
    app.post(
      `/me/notifications/:notificationId/${action}`,
      {
        config: { permission: { key: NOTIFICATIONS_PERMISSIONS.update } },
        schema: {
          tags,
          operationId,
          security,
          params: RequestNotificationParamsSchema,
          response: { 200: ResponseNotificationSchema, ...errorResponses },
        },
      },
      async (request, reply) => sendHttpResponse(reply, await controller.handle(request)),
    );
  }

  app.delete(
    "/me/notifications/:notificationId",
    {
      config: { permission: { key: NOTIFICATIONS_PERMISSIONS.delete } },
      schema: {
        tags,
        operationId: "deleteMyNotification",
        security,
        params: RequestNotificationParamsSchema,
        response: { 204: z.null(), ...errorResponses },
      },
    },
    async (request, reply) =>
      sendHttpResponse(reply, await controllers.deleteNotificationController.handle(request)),
  );
}
