import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { CreateCampaignExportSchema } from "#src/modules/import-export/domain/dto/CreateCampaignExportDto";
import {
  RequestCampaignExportParamsSchema,
  RequestCampaignExportsParamsSchema,
} from "#src/modules/import-export/domain/dto/RequestCampaignExportDto";
import {
  ResponseCampaignExportLinkSchema,
  ResponseCampaignExportListSchema,
  ResponseCampaignExportPreviewSchema,
  ResponseCampaignExportSchema,
} from "#src/modules/import-export/domain/dto/ResponseCampaignExportDto";
import type { DeleteCampaignExportController } from "#src/modules/import-export/http/controller/DeleteCampaignExportController";
import type { CreateCampaignExportController } from "#src/modules/import-export/http/controller/CreateCampaignExportController";
import type { GetCampaignExportController } from "#src/modules/import-export/http/controller/GetCampaignExportController";
import type { GetCampaignExportFileController } from "#src/modules/import-export/http/controller/GetCampaignExportFileController";
import type { GetCampaignExportLinkController } from "#src/modules/import-export/http/controller/GetCampaignExportLinkController";
import type { ListCampaignExportsController } from "#src/modules/import-export/http/controller/ListCampaignExportsController";
import type { PreviewCampaignExportController } from "#src/modules/import-export/http/controller/PreviewCampaignExportController";
import { IMPORT_EXPORT_PERMISSIONS } from "#src/modules/import-export/permissions/ImportExportPermissions";

type CampaignExportsRouteControllers = {
  createCampaignExportController: CreateCampaignExportController;
  listCampaignExportsController: ListCampaignExportsController;
  getCampaignExportController: GetCampaignExportController;
  getCampaignExportLinkController: GetCampaignExportLinkController;
  getCampaignExportFileController: GetCampaignExportFileController;
  previewCampaignExportController: PreviewCampaignExportController;
  deleteCampaignExportController: DeleteCampaignExportController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Import and export"];
const permission = { key: IMPORT_EXPORT_PERMISSIONS.export };
/** An export reads the campaign and stores its file apart, so archived campaigns can be exported too. */
const whileReadOnly = "exports read the campaign; the file is stored apart and counts toward no limit";

/** Exports of a campaign as a ZIP file; game masters and editors only (players get 404). */
export function registerCampaignExportsRoutes(app: FastifyInstance, controllers: CampaignExportsRouteControllers): void {
  app.post(
    "/campaigns/:campaignId/exports",
    {
      config: { permission, whileReadOnly },
      schema: {
        tags,
        operationId: "createCampaignExport",
        description:
          "Asks for an export of the whole campaign (`includeMedia`: pictures and music as files). The worker builds it; progress follows over realtime `exports`. Another export under way is 409 `exportRunning`.",
        security,
        params: RequestCampaignExportsParamsSchema,
        body: CreateCampaignExportSchema,
        response: { 202: ResponseCampaignExportSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createCampaignExportController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/exports",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "listCampaignExports",
        description: "Exports under way, failed or still downloadable, newest first.",
        security,
        params: RequestCampaignExportsParamsSchema,
        response: { 200: ResponseCampaignExportListSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listCampaignExportsController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/exports/preview",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "previewCampaignExport",
        description:
          "What an export by the actor would hold now: records per data file, media files and their size. Builds nothing.",
        security,
        params: RequestCampaignExportsParamsSchema,
        response: { 200: ResponseCampaignExportPreviewSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.previewCampaignExportController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/exports/:exportId",
    {
      config: { permission, whileReadOnly: "deletes an export file, which is no content of the campaign" },
      schema: {
        tags,
        operationId: "deleteCampaignExport",
        description: "Deletes an export and its file before its week is over; one under way is 409 `exportRunning`.",
        security,
        params: RequestCampaignExportParamsSchema,
        response: { 204: z.null(), ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteCampaignExportController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/exports/:exportId",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "getCampaignExport",
        security,
        params: RequestCampaignExportParamsSchema,
        response: { 200: ResponseCampaignExportSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getCampaignExportController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/exports/:exportId/link",
    {
      config: { cache: "private", permission },
      schema: {
        tags,
        operationId: "getCampaignExportLink",
        description:
          "A short-lived link to the finished file; `url` null where storage hands out no links (then `…/file`). Not finished is 409 `exportNotReady`.",
        security,
        params: RequestCampaignExportParamsSchema,
        response: { 200: ResponseCampaignExportLinkSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getCampaignExportLinkController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/exports/:exportId/file",
    {
      config: { cache: "private", permission },
      schema: {
        tags,
        operationId: "getCampaignExportFile",
        description: "The finished ZIP file through the API (`application/zip`). Not finished is 409 `exportNotReady`.",
        security,
        params: RequestCampaignExportParamsSchema,
        response: errorResponses(400, 401, 403, 404, 409),
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getCampaignExportFileController.handle(request)),
  );
}
