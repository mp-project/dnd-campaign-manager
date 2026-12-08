import type { FastifyInstance } from "fastify";

import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { ResponseMySubscriptionSchema } from "#src/modules/subscriptions/domain/dto/ResponseSubscriptionDto";
import type { GetMySubscriptionController } from "#src/modules/subscriptions/http/controller/GetMySubscriptionController";
import { SUBSCRIPTIONS_PERMISSIONS } from "#src/modules/subscriptions/permissions/SubscriptionsPermissions";

const security = [{ bearerAuth: [] }] as const;
const tags = ["Subscriptions"];

export function registerSubscriptionsRoutes(
  app: FastifyInstance,
  controllers: { getMySubscriptionController: GetMySubscriptionController },
): void {
  app.get(
    "/me/subscription",
    {
      config: { cache: "private", permission: { key: SUBSCRIPTIONS_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "getMySubscription",
        security,
        response: { 200: ResponseMySubscriptionSchema, ...errorResponses(401, 403) },
      },
    },
    async (request, reply) =>
      sendHttpResponse(reply, await controllers.getMySubscriptionController.handle(request)),
  );
}
