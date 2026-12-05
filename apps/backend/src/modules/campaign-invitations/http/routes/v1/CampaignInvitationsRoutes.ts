import { z } from "zod";
import type { FastifyInstance } from "fastify";

import { errorResponseDto } from "#core/http/dto";
import { sendHttpResponse } from "#core/http/httpResponse";
import { SENSITIVE_ROUTE_RATE_LIMIT } from "#core/http/rateLimit";
import { CreateCampaignInvitationSchema } from "#src/modules/campaign-invitations/domain/dto/CreateCampaignInvitationDto";
import {
  AcceptCampaignInvitationSchema,
  CampaignInvitationItemParamsSchema,
  CampaignInvitationLookupQuerySchema,
  CampaignInvitationParamsSchema,
  MyCampaignInvitationParamsSchema,
} from "#src/modules/campaign-invitations/domain/dto/RequestCampaignInvitationDto";
import {
  AcceptCampaignInvitationResponseSchema,
  CampaignInvitationListResponseSchema,
  CampaignInvitationResponseSchema,
  CampaignInvitationTargetResponseSchema,
  MyCampaignInvitationListResponseSchema,
} from "#src/modules/campaign-invitations/domain/dto/ResponseCampaignInvitationDto";
import {
  CampaignInvitationPreviewResponseSchema,
  PreviewCampaignInvitationSchema,
} from "#src/modules/campaign-invitations/domain/dto/PreviewCampaignInvitationDto";
import { AcceptCampaignInvitationController } from "#src/modules/campaign-invitations/http/controller/AcceptCampaignInvitationController";
import { AcceptMyCampaignInvitationController } from "#src/modules/campaign-invitations/http/controller/AcceptMyCampaignInvitationController";
import { CreateCampaignInvitationController } from "#src/modules/campaign-invitations/http/controller/CreateCampaignInvitationController";
import { DeclineCampaignInvitationController } from "#src/modules/campaign-invitations/http/controller/DeclineCampaignInvitationController";
import { DeclineMyCampaignInvitationController } from "#src/modules/campaign-invitations/http/controller/DeclineMyCampaignInvitationController";
import { DeleteCampaignInvitationController } from "#src/modules/campaign-invitations/http/controller/DeleteCampaignInvitationController";
import { ListCampaignInvitationsController } from "#src/modules/campaign-invitations/http/controller/ListCampaignInvitationsController";
import { ListMyCampaignInvitationsController } from "#src/modules/campaign-invitations/http/controller/ListMyCampaignInvitationsController";
import { LookupCampaignInvitationTargetController } from "#src/modules/campaign-invitations/http/controller/LookupCampaignInvitationTargetController";
import { PreviewCampaignInvitationController } from "#src/modules/campaign-invitations/http/controller/PreviewCampaignInvitationController";
import { CAMPAIGN_INVITATION_PERMISSIONS } from "#src/modules/campaign-invitations/permissions/CampaignInvitationsPermissions";

type CampaignInvitationsRouteControllers = {
  createCampaignInvitationController: CreateCampaignInvitationController;
  listCampaignInvitationsController: ListCampaignInvitationsController;
  lookupCampaignInvitationTargetController: LookupCampaignInvitationTargetController;
  deleteCampaignInvitationController: DeleteCampaignInvitationController;
  acceptCampaignInvitationController: AcceptCampaignInvitationController;
  listMyCampaignInvitationsController: ListMyCampaignInvitationsController;
  acceptMyCampaignInvitationController: AcceptMyCampaignInvitationController;
  declineMyCampaignInvitationController: DeclineMyCampaignInvitationController;
  previewCampaignInvitationController: PreviewCampaignInvitationController;
  declineCampaignInvitationController: DeclineCampaignInvitationController;
};

const tags = ["Campaign Invitations"];
const security = [{ bearerAuth: [] }] as const;

export function registerCampaignInvitationsRoutes(
  app: FastifyInstance,
  controllers: CampaignInvitationsRouteControllers,
): void {
  app.post(
    "/campaigns/:campaignId/invitations",
    {
      config: {
        permission: { key: CAMPAIGN_INVITATION_PERMISSIONS.create },
        rateLimit: SENSITIVE_ROUTE_RATE_LIMIT,
      },
      schema: {
        tags,
        operationId: "createCampaignInvitation",
        security,
        params: CampaignInvitationParamsSchema,
        body: CreateCampaignInvitationSchema,
        response: {
          201: CampaignInvitationResponseSchema,
          400: errorResponseDto,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
          409: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createCampaignInvitationController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/invitations",
    {
      config: { permission: { key: CAMPAIGN_INVITATION_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "listCampaignInvitations",
        security,
        params: CampaignInvitationParamsSchema,
        response: {
          200: CampaignInvitationListResponseSchema,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listCampaignInvitationsController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/invitations/lookup",
    {
      config: { permission: { key: CAMPAIGN_INVITATION_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "lookupCampaignInvitationTarget",
        security,
        params: CampaignInvitationParamsSchema,
        querystring: CampaignInvitationLookupQuerySchema,
        response: {
          200: CampaignInvitationTargetResponseSchema,
          400: errorResponseDto,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
          409: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.lookupCampaignInvitationTargetController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/invitations/:invitationId",
    {
      config: { permission: { key: CAMPAIGN_INVITATION_PERMISSIONS.revoke }, whileReadOnly: "revoking only ends an invitation" },
      schema: {
        tags,
        operationId: "revokeCampaignInvitation",
        security,
        params: CampaignInvitationItemParamsSchema,
        response: {
          204: z.null(),
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteCampaignInvitationController.handle(request)),
  );

  app.post(
    "/invitations/accept",
    {
      config: {
        rateLimit: SENSITIVE_ROUTE_RATE_LIMIT,
        permission: { key: CAMPAIGN_INVITATION_PERMISSIONS.accept },
      },
      schema: {
        tags,
        operationId: "acceptCampaignInvitation",
        security,
        body: AcceptCampaignInvitationSchema,
        response: {
          200: AcceptCampaignInvitationResponseSchema,
          400: errorResponseDto,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
          409: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.acceptCampaignInvitationController.handle(request)),
  );

  app.post(
    "/invitations/preview",
    {
      config: {
        public: "invitation link before signing in; the one-time token in the body is the secret",
        rateLimit: SENSITIVE_ROUTE_RATE_LIMIT,
      },
      schema: {
        tags,
        operationId: "previewCampaignInvitation",
        body: PreviewCampaignInvitationSchema,
        response: {
          200: CampaignInvitationPreviewResponseSchema,
          400: errorResponseDto,
          404: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.previewCampaignInvitationController.handle(request)),
  );

  app.post(
    "/invitations/decline",
    {
      config: {
        rateLimit: SENSITIVE_ROUTE_RATE_LIMIT,
        permission: { key: CAMPAIGN_INVITATION_PERMISSIONS.accept },
      },
      schema: {
        tags,
        operationId: "declineCampaignInvitation",
        security,
        body: AcceptCampaignInvitationSchema,
        response: {
          204: z.null(),
          400: errorResponseDto,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
          409: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.declineCampaignInvitationController.handle(request)),
  );

  app.get(
    "/me/invitations",
    {
      config: { cache: "private", permission: { key: CAMPAIGN_INVITATION_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "listMyCampaignInvitations",
        security,
        response: {
          200: MyCampaignInvitationListResponseSchema,
          401: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listMyCampaignInvitationsController.handle(request)),
  );

  app.post(
    "/me/invitations/:invitationId/accept",
    {
      config: { permission: { key: CAMPAIGN_INVITATION_PERMISSIONS.accept } },
      schema: {
        tags,
        operationId: "acceptMyCampaignInvitation",
        security,
        params: MyCampaignInvitationParamsSchema,
        response: {
          200: AcceptCampaignInvitationResponseSchema,
          400: errorResponseDto,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
          409: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.acceptMyCampaignInvitationController.handle(request)),
  );

  app.post(
    "/me/invitations/:invitationId/decline",
    {
      config: { permission: { key: CAMPAIGN_INVITATION_PERMISSIONS.accept } },
      schema: {
        tags,
        operationId: "declineMyCampaignInvitation",
        security,
        params: MyCampaignInvitationParamsSchema,
        response: {
          204: z.null(),
          400: errorResponseDto,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
          409: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.declineMyCampaignInvitationController.handle(request)),
  );
}
