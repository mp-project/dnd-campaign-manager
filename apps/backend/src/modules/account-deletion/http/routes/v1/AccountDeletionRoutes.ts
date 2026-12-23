import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { errorResponseDto } from "#core/http/dto";
import { sendHttpResponse } from "#core/http/httpResponse";
import { RequestAccountDeletionSchema } from "#src/modules/account-deletion/domain/dto/RequestAccountDeletionDto";
import type { RequestAccountDeletionController } from "#src/modules/account-deletion/http/controller/RequestAccountDeletionController";
import { ACCOUNT_DELETION_PERMISSIONS } from "#src/modules/account-deletion/permissions/AccountDeletionPermissions";

type AccountDeletionRouteControllers = {
  requestAccountDeletionController: RequestAccountDeletionController;
};

const tags = ["Account"];
const security = [{ bearerAuth: [] }] as const;

export function registerAccountDeletionRoutes(app: FastifyInstance, controllers: AccountDeletionRouteControllers): void {
  app.post(
    "/me/deletion",
    {
      config: {
        permission: { key: ACCOUNT_DELETION_PERMISSIONS.requestOwn },
      },
      schema: {
        tags,
        operationId: "requestAccountDeletion",
        description:
          "Deletes the own account: it is blocked at once and its content, campaigns and profile are deleted within the hour. " +
          "`confirmName` must be the account's current display name (else 400 with `details.reason` `confirmName`).",
        security,
        body: RequestAccountDeletionSchema,
        response: {
          204: z.null(),
          400: errorResponseDto,
          401: errorResponseDto,
          403: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.requestAccountDeletionController.handle(request)),
  );
}
