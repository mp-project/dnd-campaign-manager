import type { FastifyInstance } from "fastify";

import { errorResponseDto } from "#core/http/dto";
import { sendHttpResponse } from "#core/http/httpResponse";
import {
  ResponseMeCampaignOverviewSchema,
  ResponseMeSchema,
} from "#src/modules/users/domain/dto/ResponseUsersDto";
import { UpdateMeSchema } from "#src/modules/users/domain/dto/UpdateMeDto";
import { UpdateSettingsSchema } from "#src/modules/users/domain/dto/UpdateSettingsDto";
import { AcceptTermsSchema } from "#src/modules/users/domain/dto/AcceptTermsDto";
import { USERS_PERMISSIONS } from "#src/modules/users/permissions/UsersPermissions";
import { GetMeController } from "#src/modules/users/http/controller/GetMeController";
import { UpdateMeController } from "#src/modules/users/http/controller/UpdateMeController";
import { UpdateSettingsController } from "#src/modules/users/http/controller/UpdateSettingsController";
import { GetMyCampaignOverviewController } from "#src/modules/users/http/controller/GetMyCampaignOverviewController";
import { AcceptTermsController } from "#src/modules/users/http/controller/AcceptTermsController";
import { SeeBetaNoticeController } from "#src/modules/users/http/controller/SeeBetaNoticeController";

type UsersRouteControllers = {
  getMeController: GetMeController;
  updateMeController: UpdateMeController;
  updateSettingsController: UpdateSettingsController;
  getMyCampaignOverviewController: GetMyCampaignOverviewController;
  acceptTermsController: AcceptTermsController;
  seeBetaNoticeController: SeeBetaNoticeController;
};

const tags = ["Users"];
const security = [{ bearerAuth: [] }] as const;

export function registerUsersRoutes(
  app: FastifyInstance,
  controllers: UsersRouteControllers,
): void {
  app.get(
    "/me",
    {
      config: {
        cache: "private",
        permission: { key: USERS_PERMISSIONS.readSelf },
      },
      schema: {
        tags,
        operationId: "getMe",
        security,
        response: {
          200: ResponseMeSchema,
          401: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getMeController.handle(request)),
  );

  app.patch(
    "/me",
    {
      config: {
        permission: { key: USERS_PERMISSIONS.updateSelf },
      },
      schema: {
        tags,
        operationId: "updateMe",
        security,
        body: UpdateMeSchema,
        response: {
          200: ResponseMeSchema,
          400: errorResponseDto,
          401: errorResponseDto,
          409: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateMeController.handle(request)),
  );

  app.patch(
    "/me/settings",
    {
      config: {
        permission: { key: USERS_PERMISSIONS.updateSelf },
      },
      schema: {
        tags,
        operationId: "updateMySettings",
        security,
        body: UpdateSettingsSchema,
        response: {
          200: ResponseMeSchema,
          400: errorResponseDto,
          401: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateSettingsController.handle(request)),
  );

  app.post(
    "/me/terms-acceptance",
    {
      config: {
        permission: { key: USERS_PERMISSIONS.updateSelf },
      },
      schema: {
        tags,
        operationId: "acceptTerms",
        security,
        body: AcceptTermsSchema,
        response: {
          200: ResponseMeSchema,
          400: errorResponseDto,
          401: errorResponseDto,
          409: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.acceptTermsController.handle(request)),
  );

  app.post(
    "/me/beta-notice",
    {
      config: {
        permission: { key: USERS_PERMISSIONS.updateSelf },
      },
      schema: {
        tags,
        operationId: "seeBetaNotice",
        security,
        response: {
          200: ResponseMeSchema,
          401: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.seeBetaNoticeController.handle(request)),
  );

  app.get(
    "/me/campaigns",
    {
      config: {
        cache: "private",
        permission: { key: USERS_PERMISSIONS.readSelf },
      },
      schema: {
        tags,
        operationId: "getMyCampaignOverview",
        security,
        response: {
          200: ResponseMeCampaignOverviewSchema,
          401: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getMyCampaignOverviewController.handle(request)),
  );
}
