import { z } from "zod";
import type { FastifyInstance } from "fastify";

import { errorResponseDto } from "#core/http/dto";
import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { CreateCampaignSchema } from "#src/modules/campaigns/domain/dto/CreateCampaignDto";
import { UpdateCampaignSchema } from "#src/modules/campaigns/domain/dto/UpdateCampaignDto";
import { AdvanceCampaignTimeSchema } from "#src/modules/campaigns/domain/dto/AdvanceCampaignTimeDto";
import { CorrectCampaignTimeSchema } from "#src/modules/campaigns/domain/dto/CorrectCampaignTimeDto";
import { PurgeCampaignSchema } from "#src/modules/campaigns/domain/dto/PurgeCampaignDto";
import {
  RequestCampaignListQuerySchema,
  RequestCampaignParamsSchema,
} from "#src/modules/campaigns/domain/dto/RequestCampaignDto";
import {
  ResponseCampaignListSchema,
  ResponseCampaignSchema,
  ResponseUpdateCampaignSchema,
} from "#src/modules/campaigns/domain/dto/ResponseCampaignDto";
import {
  ChooseWritableCampaignsSchema,
  ResponseWritableCampaignsSchema,
} from "#src/modules/campaigns/domain/dto/WritableCampaignsDto";
import { CAMPAIGNS_PERMISSIONS } from "#src/modules/campaigns/permissions/CampaignsPermissions";
import { ListCampaignsController } from "#src/modules/campaigns/http/controller/ListCampaignsController";
import { GetCampaignByIdController } from "#src/modules/campaigns/http/controller/GetCampaignByIdController";
import { CreateCampaignController } from "#src/modules/campaigns/http/controller/CreateCampaignController";
import { UpdateCampaignController } from "#src/modules/campaigns/http/controller/UpdateCampaignController";
import { DeleteCampaignController } from "#src/modules/campaigns/http/controller/DeleteCampaignController";
import { RestoreCampaignController } from "#src/modules/campaigns/http/controller/RestoreCampaignController";
import { PurgeCampaignController } from "#src/modules/campaigns/http/controller/PurgeCampaignController";
import { AdvanceCampaignTimeController } from "#src/modules/campaigns/http/controller/AdvanceCampaignTimeController";
import { CorrectCampaignTimeController } from "#src/modules/campaigns/http/controller/CorrectCampaignTimeController";
import { GetOwnLibraryController } from "#src/modules/campaigns/http/controller/GetOwnLibraryController";
import { ListWritableCampaignsController } from "#src/modules/campaigns/http/controller/ListWritableCampaignsController";
import { OpenLibraryController } from "#src/modules/campaigns/http/controller/OpenLibraryController";
import { ResponseLibrarySchema, ResponseOwnLibrarySchema } from "#src/modules/campaigns/domain/dto/LibraryDto";
import { ChooseWritableCampaignsController } from "#src/modules/campaigns/http/controller/ChooseWritableCampaignsController";

type CampaignsRouteControllers = {
  listCampaignsController: ListCampaignsController;
  getCampaignByIdController: GetCampaignByIdController;
  createCampaignController: CreateCampaignController;
  updateCampaignController: UpdateCampaignController;
  deleteCampaignController: DeleteCampaignController;
  restoreCampaignController: RestoreCampaignController;
  purgeCampaignController: PurgeCampaignController;
  advanceCampaignTimeController: AdvanceCampaignTimeController;
  correctCampaignTimeController: CorrectCampaignTimeController;
  listWritableCampaignsController: ListWritableCampaignsController;
  getOwnLibraryController: GetOwnLibraryController;
  openLibraryController: OpenLibraryController;
  chooseWritableCampaignsController: ChooseWritableCampaignsController;
};

const tags = ["Campaigns"];
const security = [{ bearerAuth: [] }] as const;

export function registerCampaignsRoutes(
  app: FastifyInstance,
  controllers: CampaignsRouteControllers,
): void {
  app.get(
    "/campaigns",
    {
      config: {
        permission: { key: CAMPAIGNS_PERMISSIONS.read },
      },
      schema: {
        tags,
        operationId: "listCampaigns",
        security,
        querystring: RequestCampaignListQuerySchema,
        response: {
          200: ResponseCampaignListSchema,
          401: errorResponseDto,
          403: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listCampaignsController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId",
    {
      config: {
        permission: { key: CAMPAIGNS_PERMISSIONS.read },
      },
      schema: {
        tags,
        operationId: "getCampaignById",
        security,
        params: RequestCampaignParamsSchema,
        response: {
          200: ResponseCampaignSchema,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getCampaignByIdController.handle(request)),
  );

  app.post(
    "/campaigns",
    {
      config: {
        permission: { key: CAMPAIGNS_PERMISSIONS.create },
      },
      schema: {
        tags,
        operationId: "createCampaign",
        security,
        body: CreateCampaignSchema,
        response: {
          201: ResponseCampaignSchema,
          400: errorResponseDto,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
          409: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createCampaignController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId",
    {
      config: {
        permission: { key: CAMPAIGNS_PERMISSIONS.update },
      },
      schema: {
        tags,
        operationId: "updateCampaign",
        security,
        params: RequestCampaignParamsSchema,
        body: UpdateCampaignSchema,
        response: {
          200: ResponseUpdateCampaignSchema,
          400: errorResponseDto,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
          409: errorResponseDto,
          412: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateCampaignController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId",
    {
      config: {
        permission: { key: CAMPAIGNS_PERMISSIONS.archive },
        whileReadOnly: "archiving frees a place of the plan; an archived campaign stays archived",
      },
      schema: {
        tags,
        operationId: "archiveCampaign",
        security,
        params: RequestCampaignParamsSchema,
        response: {
          204: z.null(),
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
          412: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteCampaignController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/restore",
    {
      config: {
        permission: { key: CAMPAIGNS_PERMISSIONS.archive },
        whileReadOnly: "brings an archived campaign back, if the plan has a place for it",
      },
      schema: {
        tags,
        operationId: "restoreCampaign",
        description: "Brings an archived campaign back (409 when it isn't archived).",
        security,
        params: RequestCampaignParamsSchema,
        response: {
          204: z.null(),
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
          409: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.restoreCampaignController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/purge",
    {
      config: {
        permission: { key: CAMPAIGNS_PERMISSIONS.purge },
        whileReadOnly: "deletes the campaign for good",
      },
      schema: {
        tags,
        operationId: "purgeCampaign",
        description:
          "Deletes the campaign for good, archived or not, with all its content, files and history. " +
          "`confirmName` must be the campaign's current name (else 400 with `details.reason` `confirmName`).",
        security,
        params: RequestCampaignParamsSchema,
        body: PurgeCampaignSchema,
        response: {
          204: z.null(),
          400: errorResponseDto,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.purgeCampaignController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/time/advance",
    {
      config: {
        permission: { key: CAMPAIGNS_PERMISSIONS.advanceTime },
      },
      schema: {
        tags,
        operationId: "advanceCampaignTime",
        security,
        params: RequestCampaignParamsSchema,
        body: AdvanceCampaignTimeSchema,
        response: {
          200: ResponseCampaignSchema,
          400: errorResponseDto,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
          409: errorResponseDto,
          412: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.advanceCampaignTimeController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/time/correct",
    {
      config: {
        permission: { key: CAMPAIGNS_PERMISSIONS.correctTime },
      },
      schema: {
        tags,
        operationId: "correctCampaignTime",
        security,
        params: RequestCampaignParamsSchema,
        body: CorrectCampaignTimeSchema,
        response: {
          200: ResponseCampaignSchema,
          400: errorResponseDto,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
          409: errorResponseDto,
          412: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.correctCampaignTimeController.handle(request)),
  );

  app.get(
    "/me/writable-campaigns",
    {
      config: { cache: "private", permission: { key: CAMPAIGNS_PERMISSIONS.chooseWritable } },
      schema: {
        tags,
        operationId: "listMyWritableCampaigns",
        description:
          "The own active campaigns in the order they stay writable over the plan's limit (chosen ones first, then the oldest).",
        security,
        response: { 200: ResponseWritableCampaignsSchema, ...errorResponses(401, 403) },
      },
    },
    async (request, reply) =>
      sendHttpResponse(reply, await controllers.listWritableCampaignsController.handle(request)),
  );

  app.put(
    "/me/writable-campaigns",
    {
      config: { permission: { key: CAMPAIGNS_PERMISSIONS.chooseWritable } },
      schema: {
        tags,
        operationId: "chooseMyWritableCampaigns",
        description:
          "Chooses which own active campaigns stay writable while owning more than the plan allows (400 `tooMany` beyond the limit, 404 for campaigns that aren't own and active).",
        security,
        body: ChooseWritableCampaignsSchema,
        response: { 200: ResponseWritableCampaignsSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) =>
      sendHttpResponse(reply, await controllers.chooseWritableCampaignsController.handle(request)),
  );

  app.get(
    "/me/library",
    {
      config: { cache: "private", permission: { key: CAMPAIGNS_PERMISSIONS.library } },
      schema: {
        tags,
        operationId: "getMyLibrary",
        description: "The own library (the container of own content outside campaigns), null before it was set up.",
        security,
        response: { 200: ResponseOwnLibrarySchema, ...errorResponses(401, 403) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getOwnLibraryController.handle(request)),
  );

  app.post(
    "/me/library",
    {
      config: { permission: { key: CAMPAIGNS_PERMISSIONS.library } },
      schema: {
        tags,
        operationId: "openMyLibrary",
        description:
          "Sets up the own library on first use (201) or answers it (200). Its id is the campaign id of the content routes; it is in no campaign list or limit and takes no members (409 `noRuleset` without an active ruleset).",
        security,
        response: { 200: ResponseLibrarySchema, 201: ResponseLibrarySchema, ...errorResponses(401, 403, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.openLibraryController.handle(request)),
  );
}
