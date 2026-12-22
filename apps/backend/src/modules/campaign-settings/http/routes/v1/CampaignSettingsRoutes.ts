import type { FastifyInstance } from "fastify";

import { errorResponseDto } from "#core/http/dto";
import { sendHttpResponse } from "#core/http/httpResponse";
import { RequestCampaignSettingsParamsSchema } from "#src/modules/campaign-settings/domain/dto/RequestCampaignSettingsDto";
import { ResponseCampaignSettingsSchema } from "#src/modules/campaign-settings/domain/dto/ResponseCampaignSettingsDto";
import { UpdatePlayerRightsSchema } from "#src/modules/campaign-settings/domain/dto/UpdatePlayerRightsDto";
import { UpdateTableRulesSchema } from "#src/modules/campaign-settings/domain/dto/UpdateTableRulesDto";
import { UpdateReputationSettingsSchema } from "#src/modules/campaign-settings/domain/dto/UpdateReputationSettingsDto";
import { UpdatePartySchema } from "#src/modules/campaign-settings/domain/dto/UpdatePartyDto";
import { UpdateProgressionSchema } from "#src/modules/campaign-settings/domain/dto/UpdateProgressionDto";
import { UpdateContentFilterSchema } from "#src/modules/campaign-settings/domain/dto/UpdateContentFilterDto";
import { UpdateGameTableSettingsSchema } from "#src/modules/campaign-settings/domain/dto/UpdateGameTableSettingsDto";
import { UpdateUnitsSchema } from "#src/modules/campaign-settings/domain/dto/UpdateUnitsDto";
import type { GetCampaignSettingsController } from "#src/modules/campaign-settings/http/controller/GetCampaignSettingsController";
import type { UpdatePlayerRightsController } from "#src/modules/campaign-settings/http/controller/UpdatePlayerRightsController";
import type { UpdateTableRulesController } from "#src/modules/campaign-settings/http/controller/UpdateTableRulesController";
import type { UpdateReputationSettingsController } from "#src/modules/campaign-settings/http/controller/UpdateReputationSettingsController";
import type { UpdatePartyController } from "#src/modules/campaign-settings/http/controller/UpdatePartyController";
import type { UpdateProgressionController } from "#src/modules/campaign-settings/http/controller/UpdateProgressionController";
import type { UpdateContentFilterController } from "#src/modules/campaign-settings/http/controller/UpdateContentFilterController";
import type { UpdateGameTableSettingsController } from "#src/modules/campaign-settings/http/controller/UpdateGameTableSettingsController";
import type { UpdateUnitsController } from "#src/modules/campaign-settings/http/controller/UpdateUnitsController";
import { CAMPAIGN_SETTINGS_PERMISSIONS } from "#src/modules/campaign-settings/permissions/CampaignSettingsPermissions";

type CampaignSettingsRouteControllers = {
  getCampaignSettingsController: GetCampaignSettingsController;
  updateTableRulesController: UpdateTableRulesController;
  updatePlayerRightsController: UpdatePlayerRightsController;
  updateGameTableSettingsController: UpdateGameTableSettingsController;
  updateUnitsController: UpdateUnitsController;
  updateContentFilterController: UpdateContentFilterController;
  updatePartyController: UpdatePartyController;
  updateProgressionController: UpdateProgressionController;
  updateReputationSettingsController: UpdateReputationSettingsController;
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

  app.patch(
    "/campaigns/:campaignId/settings/game-table",
    {
      config: { permission: { key: CAMPAIGN_SETTINGS_PERMISSIONS.update } },
      schema: {
        tags,
        operationId: "updateCampaignGameTableSettings",
        description:
          "Chooses how the game table shows the running session (game master): an open book or one sheet to scroll. `expectedVersion` is the settings' version, 0 while nothing was stored.",
        security,
        params: RequestCampaignSettingsParamsSchema,
        body: UpdateGameTableSettingsSchema,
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
      sendHttpResponse(reply, await controllers.updateGameTableSettingsController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/settings/units",
    {
      config: { permission: { key: CAMPAIGN_SETTINGS_PERMISSIONS.update } },
      schema: {
        tags,
        operationId: "updateCampaignUnits",
        description:
          "Changes the units distances and weights are shown in (game master); content keeps feet. `expectedVersion` is the settings' version, 0 while nothing was stored.",
        security,
        params: RequestCampaignSettingsParamsSchema,
        body: UpdateUnitsSchema,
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
      sendHttpResponse(reply, await controllers.updateUnitsController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/settings/content-filter",
    {
      config: { permission: { key: CAMPAIGN_SETTINGS_PERMISSIONS.update } },
      schema: {
        tags,
        operationId: "updateCampaignContentFilter",
        description:
          "Chooses the language content lists and pickers start with (game master), `null` for every language. `expectedVersion` is the settings' version, 0 while nothing was stored.",
        security,
        params: RequestCampaignSettingsParamsSchema,
        body: UpdateContentFilterSchema,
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
      sendHttpResponse(reply, await controllers.updateContentFilterController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/settings/reputation",
    {
      config: { permission: { key: CAMPAIGN_SETTINGS_PERMISSIONS.update } },
      schema: {
        tags,
        operationId: "updateCampaignReputationSettings",
        description:
          "Switches the group's reputation on or off (game master); accounts stay while it is off. `expectedVersion` is the settings' version, 0 while nothing was stored.",
        security,
        params: RequestCampaignSettingsParamsSchema,
        body: UpdateReputationSettingsSchema,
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
      sendHttpResponse(reply, await controllers.updateReputationSettingsController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/settings/party",
    {
      config: { permission: { key: CAMPAIGN_SETTINGS_PERMISSIONS.update } },
      schema: {
        tags,
        operationId: "updateCampaignParty",
        description:
          "Changes the group encounters are planned for (game master): how many characters of which level. `expectedVersion` is the settings' version, 0 while nothing was stored.",
        security,
        params: RequestCampaignSettingsParamsSchema,
        body: UpdatePartySchema,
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
    async (request, reply) => sendHttpResponse(reply, await controllers.updatePartyController.handle(request)),
  );
  app.patch(
    "/campaigns/:campaignId/settings/progression",
    {
      config: { permission: { key: CAMPAIGN_SETTINGS_PERMISSIONS.update } },
      schema: {
        tags,
        operationId: "updateCampaignProgression",
        description:
          "Changes how the campaign's characters advance (game master): experience points or milestones, and whether hit points of a new level may be rolled. `expectedVersion` is the settings' version, 0 while nothing was stored.",
        security,
        params: RequestCampaignSettingsParamsSchema,
        body: UpdateProgressionSchema,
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
    async (request, reply) => sendHttpResponse(reply, await controllers.updateProgressionController.handle(request)),
  );
}
