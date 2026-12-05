import { z } from "zod";
import type { FastifyInstance } from "fastify";

import { errorResponseDto } from "#core/http/dto";
import { sendHttpResponse } from "#core/http/httpResponse";
import { CAMPAIGN_MEMBERSHIP_PERMISSIONS } from "#src/modules/campaign-memberships/permissions/CampaignMembershipsPermissions";
import {
  CampaignMemberListResponseSchema,
  UpdateCampaignMembershipResponseSchema,
} from "#src/modules/campaign-memberships/domain/dto/ResponseCampaignMembershipDto";
import { CampaignMembershipPermissionsResponseSchema } from "#src/modules/campaign-memberships/domain/dto/ResponseCampaignMembershipPermissionsDto";
import {
  CampaignMembershipItemParamsSchema,
  CampaignMembershipParamsSchema,
} from "#src/modules/campaign-memberships/domain/dto/RequestCampaignMembershipDto";
import { UpdateCampaignMembershipRoleSchema } from "#src/modules/campaign-memberships/domain/dto/UpdateCampaignMembershipDto";
import { DeleteCampaignMemberController } from "#src/modules/campaign-memberships/http/controller/DeleteCampaignMemberController";
import { GetMyCampaignPermissionsController } from "#src/modules/campaign-memberships/http/controller/GetMyCampaignPermissionsController";
import { ListCampaignMembersController } from "#src/modules/campaign-memberships/http/controller/ListCampaignMembersController";
import { UpdateCampaignMemberController } from "#src/modules/campaign-memberships/http/controller/UpdateCampaignMemberController";

type CampaignMembershipsRouteControllers = {
  listCampaignMembersController: ListCampaignMembersController;
  updateCampaignMemberController: UpdateCampaignMemberController;
  deleteCampaignMemberController: DeleteCampaignMemberController;
  getMyCampaignPermissionsController: GetMyCampaignPermissionsController;
};

const tags = ["Campaign Memberships"];
const security = [{ bearerAuth: [] }] as const;

export function registerCampaignMembershipsRoutes(
  app: FastifyInstance,
  controllers: CampaignMembershipsRouteControllers,
): void {
  app.get(
    "/campaigns/:campaignId/members",
    {
      config: {
        permission: { key: CAMPAIGN_MEMBERSHIP_PERMISSIONS.read },
      },
      schema: {
        tags,
        operationId: "listCampaignMembers",
        security,
        params: CampaignMembershipParamsSchema,
        response: {
          200: CampaignMemberListResponseSchema,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listCampaignMembersController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/members/:memberId",
    {
      config: {
        permission: { key: CAMPAIGN_MEMBERSHIP_PERMISSIONS.updateRole },
      },
      schema: {
        tags,
        operationId: "changeCampaignMemberRole",
        security,
        params: CampaignMembershipItemParamsSchema,
        body: UpdateCampaignMembershipRoleSchema,
        response: {
          200: UpdateCampaignMembershipResponseSchema,
          400: errorResponseDto,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
          409: errorResponseDto,
          412: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateCampaignMemberController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/members/:memberId",
    {
      config: {
        whileReadOnly: "members may leave and be removed: it only ends access",
        permission: { key: CAMPAIGN_MEMBERSHIP_PERMISSIONS.revoke },
      },
      schema: {
        tags,
        operationId: "revokeCampaignMember",
        security,
        params: CampaignMembershipItemParamsSchema,
        response: {
          204: z.null(),
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
          409: errorResponseDto,
          412: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteCampaignMemberController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/me/permissions",
    {
      config: {
        permission: { key: CAMPAIGN_MEMBERSHIP_PERMISSIONS.read },
      },
      schema: {
        tags,
        operationId: "getMyCampaignMemberPermissions",
        security,
        params: CampaignMembershipParamsSchema,
        response: {
          200: CampaignMembershipPermissionsResponseSchema,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getMyCampaignPermissionsController.handle(request)),
  );
}
