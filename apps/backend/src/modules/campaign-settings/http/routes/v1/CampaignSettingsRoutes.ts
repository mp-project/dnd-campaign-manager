import type { FastifyInstance } from "fastify";

import { errorResponseDto } from "#core/http/dto";
import { sendHttpResponse } from "#core/http/httpResponse";
import { RequestCampaignSettingsParamsSchema } from "#src/modules/campaign-settings/domain/dto/RequestCampaignSettingsDto";
import { ResponseCampaignSettingsSchema } from "#src/modules/campaign-settings/domain/dto/ResponseCampaignSettingsDto";
import { UpdatePlayerRightsSchema } from "#src/modules/campaign-settings/domain/dto/UpdatePlayerRightsDto";
import { UpdateTableRulesSchema } from "#src/modules/campaign-settings/domain/dto/UpdateTableRulesDto";
import type { GetCampaignSettingsController } from "#src/modules/campaign-settings/http/controller/GetCampaignSettingsController";
import type { UpdatePlayerRightsController } from "#src/modules/campaign-settings/http/controller/UpdatePlayerRightsController";
import type { UpdateTableRulesController } from "#src/modules/campaign-settings/http/controller/UpdateTableRulesController";
import { CAMPAIGN_SETTINGS_PERMISSIONS } from "#src/modules/campaign-settings/permissions/CampaignSettingsPermissions";

export type CampaignSettingsRouteControllers = {
  getCampaignSettingsController: GetCampaignSettingsController;
  updateTableRulesController: UpdateTableRulesController;
  updatePlayerRightsController: UpdatePlayerRightsController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Campaign settings"];

export function registerCampaignSettingsRoutes(app: FastifyInstance, controllers: CampaignSettingsRouteControllers): void {
  app.get(
    "/campaigns/:campaignId/settings",
    {
      config: { permission: { key: CAMPAIGN_SETTINGS_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "getCampaignSettings",
        security,
        params: RequestCampaignSettingsParamsSchema,
        response: {
          200: ResponseCampaignSettingsSchema,
          400: errorResponseDto,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
        },
      },
    },
    async (request, reply) =>
      sendHttpResponse(reply, await controllers.getCampaignSettingsController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/settings/table-rules",
    {
      config: { permission: { key: CAMPAIGN_SETTINGS_PERMISSIONS.update } },
      schema: {
        tags,
        operationId: "updateCampaignTableRules",
        description:
          "Changes the sent parts of the table rules (game master). `expectedVersion` is the settings' version, 0 while nothing was stored.",
        security,
        params: RequestCampaignSettingsParamsSchema,
        body: UpdateTableRulesSchema,
        response: {
          200: ResponseCampaignSettingsSchema,
          400: errorResponseDto,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
          409: errorResponseDto,
          412: errorResponseDto,
        },
      },
    },
    async (request, reply) =>
      sendHttpResponse(reply, await controllers.updateTableRulesController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/settings/player-rights",
    {
      config: { permission: { key: CAMPAIGN_SETTINGS_PERMISSIONS.update } },
      schema: {
        tags,
        operationId: "updateCampaignPlayerRights",
        description:
          "Changes the sent player rights (game master); rights never come back through the history. `expectedVersion` is the settings' version, 0 while nothing was stored.",
        security,
        params: RequestCampaignSettingsParamsSchema,
        body: UpdatePlayerRightsSchema,
        response: {
          200: ResponseCampaignSettingsSchema,
          400: errorResponseDto,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
          409: errorResponseDto,
          412: errorResponseDto,
        },
      },
    },
    async (request, reply) =>
      sendHttpResponse(reply, await controllers.updatePlayerRightsController.handle(request)),
  );
}
