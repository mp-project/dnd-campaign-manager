import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import {
  ConfirmCampaignImportSchema,
  CreateCampaignImportSchema,
  RequestCampaignImportParamsSchema,
  RequestCampaignImportPartParamsSchema,
  RequestCampaignImportsParamsSchema,
  RequestCampaignImportTemplateParamsSchema,
} from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import {
  ResponseCampaignImportListSchema,
  ResponseCampaignImportPartSchema,
  ResponseCampaignImportSchema,
  ResponseCampaignImportTemplateSchema,
  ResponseCampaignImportTypesSchema,
} from "#src/modules/import-export/domain/dto/ResponseCampaignImportDto";
import type { CompleteCampaignImportUploadController } from "#src/modules/import-export/http/controller/CompleteCampaignImportUploadController";
import type { ConfirmCampaignImportController } from "#src/modules/import-export/http/controller/ConfirmCampaignImportController";
import type { ResumeCampaignImportController } from "#src/modules/import-export/http/controller/ResumeCampaignImportController";
import type { CreateCampaignImportController } from "#src/modules/import-export/http/controller/CreateCampaignImportController";
import type { DeleteCampaignImportController } from "#src/modules/import-export/http/controller/DeleteCampaignImportController";
import type { GetCampaignImportController } from "#src/modules/import-export/http/controller/GetCampaignImportController";
import type { GetCampaignImportTemplateController } from "#src/modules/import-export/http/controller/GetCampaignImportTemplateController";
import type { ListCampaignImportsController } from "#src/modules/import-export/http/controller/ListCampaignImportsController";
import type { ListCampaignImportTypesController } from "#src/modules/import-export/http/controller/ListCampaignImportTypesController";
import type { UploadCampaignImportPartController } from "#src/modules/import-export/http/controller/UploadCampaignImportPartController";
import { IMPORT_EXPORT_PERMISSIONS } from "#src/modules/import-export/permissions/ImportExportPermissions";

type CampaignImportsRouteControllers = {
  listCampaignImportTypesController: ListCampaignImportTypesController;
  getCampaignImportTemplateController: GetCampaignImportTemplateController;
  createCampaignImportController: CreateCampaignImportController;
  listCampaignImportsController: ListCampaignImportsController;
  getCampaignImportController: GetCampaignImportController;
  uploadCampaignImportPartController: UploadCampaignImportPartController;
  completeCampaignImportUploadController: CompleteCampaignImportUploadController;
  confirmCampaignImportController: ConfirmCampaignImportController;
  resumeCampaignImportController: ResumeCampaignImportController;
  deleteCampaignImportController: DeleteCampaignImportController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Import and export"];
const permission = { key: IMPORT_EXPORT_PERMISSIONS.import };

/**
 * Imports of one kind of content into a campaign; game masters and editors only (players get 404).
 * The file arrives in parts, the worker checks it (preview), the person decides, the worker writes;
 * every step follows over realtime `imports`.
 */
export function registerCampaignImportsRoutes(app: FastifyInstance, controllers: CampaignImportsRouteControllers): void {
  app.get(
    "/campaigns/:campaignId/imports/types",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "listCampaignImportTypes",
        description: "The kinds of content an import can bring, named like the export's data files.",
        security,
        params: RequestCampaignImportsParamsSchema,
        response: { 200: ResponseCampaignImportTypesSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listCampaignImportTypesController.handle()),
  );

  app.get(
    "/campaigns/:campaignId/imports/templates/:contentType",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "getCampaignImportTemplate",
        description: "A JSON file of the import format with one example entry of the kind, to fill in by hand.",
        security,
        params: RequestCampaignImportTemplateParamsSchema,
        response: { 200: ResponseCampaignImportTemplateSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getCampaignImportTemplateController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/imports",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "createCampaignImport",
        description:
          "Announces an import's file (`application/zip` of an export or `application/json` of a template). Then send the parts and complete. Another import under way is 409 `importRunning`; a file too large 413.",
        security,
        params: RequestCampaignImportsParamsSchema,
        body: CreateCampaignImportSchema,
        response: { 201: ResponseCampaignImportSchema, ...errorResponses(400, 401, 403, 404, 409, 413) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createCampaignImportController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/imports",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "listCampaignImports",
        description: "The campaign's imports still kept (open ones a day, finished ones a week), newest first.",
        security,
        params: RequestCampaignImportsParamsSchema,
        response: { 200: ResponseCampaignImportListSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listCampaignImportsController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/imports/:importId",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "getCampaignImport",
        description: "One import: while uploading the parts that arrived, once checked its preview, once done its result.",
        security,
        params: RequestCampaignImportParamsSchema,
        response: { 200: ResponseCampaignImportSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getCampaignImportController.handle(request)),
  );

  app.put(
    "/campaigns/:campaignId/imports/:importId/parts/:partNumber",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "uploadCampaignImportPart",
        description:
          "Body: the bytes of one part as application/octet-stream, in the announced `partSizeBytes` (the last one the rest). Parts can arrive in any order and be sent again.",
        consumes: ["application/octet-stream"],
        security,
        params: RequestCampaignImportPartParamsSchema,
        response: { 200: ResponseCampaignImportPartSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.uploadCampaignImportPartController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/imports/:importId/complete",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "completeCampaignImportUpload",
        description:
          "Joins the parts (409 with `missingParts` if some are missing); the worker checks the file and writes a preview per entry.",
        security,
        params: RequestCampaignImportParamsSchema,
        response: { 202: ResponseCampaignImportSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.completeCampaignImportUploadController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/imports/:importId/confirm",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "confirmCampaignImport",
        description:
          "Decides a checked import (409 `importNotChecked` otherwise): `strategy` for duplicates, `actions` per entry key. The files it brings must fit the campaign's space (413). The worker writes it.",
        security,
        params: RequestCampaignImportParamsSchema,
        body: ConfirmCampaignImportSchema,
        response: { 202: ResponseCampaignImportSchema, ...errorResponses(400, 401, 403, 404, 409, 413) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.confirmCampaignImportController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/imports/:importId/resume",
    {
      config: { permission, whileReadOnly: "going on with the import that builds the campaign" },
      schema: {
        tags,
        operationId: "resumeCampaignImport",
        description:
          "Goes on with a paused import (its write was cut off more often than it starts again by itself) from where it stopped; 409 `importNotPaused` otherwise. The worker writes the rest.",
        security,
        params: RequestCampaignImportParamsSchema,
        response: { 202: ResponseCampaignImportSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.resumeCampaignImportController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/imports/:importId",
    {
      config: { permission, whileReadOnly: "dropping an import frees its file" },
      schema: {
        tags,
        operationId: "deleteCampaignImport",
        description: "Drops an import and its file; while the worker checks or writes it 409 `importRunning`.",
        security,
        params: RequestCampaignImportParamsSchema,
        response: { 204: z.null(), ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteCampaignImportController.handle(request)),
  );
}
