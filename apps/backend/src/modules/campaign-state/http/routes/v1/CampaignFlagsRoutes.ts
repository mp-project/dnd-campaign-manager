import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { CreateCampaignFlagSchema } from "#src/modules/campaign-state/domain/dto/CreateCampaignFlagDto";
import {
  RequestCampaignFlagParamsSchema,
  RequestCampaignFlagsParamsSchema,
} from "#src/modules/campaign-state/domain/dto/RequestCampaignFlagDto";
import {
  ResponseCampaignFlagListSchema,
  ResponseCampaignFlagSchema,
} from "#src/modules/campaign-state/domain/dto/ResponseCampaignFlagDto";
import {
  DeleteCampaignFlagSchema,
  UpdateCampaignFlagSchema,
} from "#src/modules/campaign-state/domain/dto/UpdateCampaignFlagDto";
import type { CreateCampaignFlagController } from "#src/modules/campaign-state/http/controller/CreateCampaignFlagController";
import type { DeleteCampaignFlagController } from "#src/modules/campaign-state/http/controller/DeleteCampaignFlagController";
import type { ListCampaignFlagsController } from "#src/modules/campaign-state/http/controller/ListCampaignFlagsController";
import type { UpdateCampaignFlagController } from "#src/modules/campaign-state/http/controller/UpdateCampaignFlagController";
import { CAMPAIGN_STATE_PERMISSIONS } from "#src/modules/campaign-state/permissions/CampaignStatePermissions";

type CampaignFlagsRouteControllers = {
  listCampaignFlagsController: ListCampaignFlagsController;
  createCampaignFlagController: CreateCampaignFlagController;
  updateCampaignFlagController: UpdateCampaignFlagController;
  deleteCampaignFlagController: DeleteCampaignFlagController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Campaign state"];

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

/** Story flags of a campaign; game masters and editors only (players get 404). */
export function registerCampaignFlagsRoutes(app: FastifyInstance, controllers: CampaignFlagsRouteControllers): void {
  app.get(
    "/campaigns/:campaignId/flags",
    {
      config: { permission: { key: CAMPAIGN_STATE_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "listCampaignFlags",
        security,
        params: RequestCampaignFlagsParamsSchema,
        response: {
          200: ResponseCampaignFlagListSchema,
          ...errorResponses(400, 401, 403, 404),
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listCampaignFlagsController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/flags",
    {
      config: { permission: { key: CAMPAIGN_STATE_PERMISSIONS.change } },
      schema: {
        tags,
        operationId: "createCampaignFlag",
        description: "Creates a story flag; a name another flag of the campaign has (any case) is 409 `nameTaken`.",
        security,
        params: RequestCampaignFlagsParamsSchema,
        body: CreateCampaignFlagSchema,
        response: {
          201: ResponseCampaignFlagSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createCampaignFlagController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/flags/:flagId",
    {
      config: { permission: { key: CAMPAIGN_STATE_PERMISSIONS.change } },
      schema: {
        tags,
        operationId: "updateCampaignFlag",
        description:
          "Renames, describes, sets or unsets a story flag. `expectedVersion` must be its current version (412 otherwise); a taken name is 409 `nameTaken`.",
        security,
        params: RequestCampaignFlagParamsSchema,
        body: UpdateCampaignFlagSchema,
        response: {
          200: ResponseCampaignFlagSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateCampaignFlagController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/flags/:flagId",
    {
      config: { permission: { key: CAMPAIGN_STATE_PERMISSIONS.change } },
      schema: {
        tags,
        operationId: "deleteCampaignFlag",
        description:
          "Deletes a story flag at `expectedVersion` (412 otherwise). While a storyline names it in a condition or a scene's effect: 409 `flagInUse` with `usages`.",
        security,
        params: RequestCampaignFlagParamsSchema,
        querystring: DeleteCampaignFlagSchema,
        response: {
          204: z.null(),
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteCampaignFlagController.handle(request)),
  );
}
