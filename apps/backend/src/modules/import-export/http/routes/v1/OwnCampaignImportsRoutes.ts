import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import {
  ConfirmOwnCampaignImportSchema,
  CreateOwnCampaignImportSchema,
  RequestOwnCampaignImportParamsSchema,
  RequestOwnCampaignImportPartParamsSchema,
} from "#src/modules/import-export/domain/dto/RequestCampaignImportDto";
import {
  ResponseCampaignImportListSchema,
  ResponseCampaignImportPartSchema,
  ResponseCampaignImportSchema,
} from "#src/modules/import-export/domain/dto/ResponseCampaignImportDto";
import type { CompleteOwnCampaignImportUploadController } from "#src/modules/import-export/http/controller/CompleteOwnCampaignImportUploadController";
import type { ConfirmOwnCampaignImportController } from "#src/modules/import-export/http/controller/ConfirmOwnCampaignImportController";
import type { ResumeOwnCampaignImportController } from "#src/modules/import-export/http/controller/ResumeOwnCampaignImportController";
import type { CreateOwnCampaignImportController } from "#src/modules/import-export/http/controller/CreateOwnCampaignImportController";
import type { DeleteOwnCampaignImportController } from "#src/modules/import-export/http/controller/DeleteOwnCampaignImportController";
import type { GetOwnCampaignImportController } from "#src/modules/import-export/http/controller/GetOwnCampaignImportController";
import type { ListOwnCampaignImportsController } from "#src/modules/import-export/http/controller/ListOwnCampaignImportsController";
import type { UploadOwnCampaignImportPartController } from "#src/modules/import-export/http/controller/UploadOwnCampaignImportPartController";
import { IMPORT_EXPORT_PERMISSIONS } from "#src/modules/import-export/permissions/ImportExportPermissions";

type OwnCampaignImportsRouteControllers = {
  createOwnCampaignImportController: CreateOwnCampaignImportController;
  listOwnCampaignImportsController: ListOwnCampaignImportsController;
  getOwnCampaignImportController: GetOwnCampaignImportController;
  uploadOwnCampaignImportPartController: UploadOwnCampaignImportPartController;
  completeOwnCampaignImportUploadController: CompleteOwnCampaignImportUploadController;
  confirmOwnCampaignImportController: ConfirmOwnCampaignImportController;
  resumeOwnCampaignImportController: ResumeOwnCampaignImportController;
  deleteOwnCampaignImportController: DeleteOwnCampaignImportController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Import and export"];
const permission = { key: IMPORT_EXPORT_PERMISSIONS.importCampaign };

/**
 * New campaigns built from an export's ZIP, each the account's own: the file arrives in parts, the
 * worker reads what it holds, the account names the campaign and its ruleset, the worker builds it
 * (read-only `IMPORTING` meanwhile; a failed build deletes it again). Followed over realtime
 * `imports` to the account.
 */
export function registerOwnCampaignImportsRoutes(app: FastifyInstance, controllers: OwnCampaignImportsRouteControllers): void {
  app.post(
    "/me/campaign-imports",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "createOwnCampaignImport",
        description:
          "Announces the ZIP of an export (`application/zip`) to build a new campaign from. Then send the parts and complete. Another one under way is 409 `importRunning`; a file too large 413.",
        security,
        body: CreateOwnCampaignImportSchema,
        response: { 201: ResponseCampaignImportSchema, ...errorResponses(400, 401, 403, 409, 413) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createOwnCampaignImportController.handle(request)),
  );

  app.get(
    "/me/campaign-imports",
    {
      config: { cache: "private", permission },
      schema: {
        tags,
        operationId: "listOwnCampaignImports",
        description: "The account's imports of whole campaigns still kept (open ones a day, finished ones a week), newest first.",
        security,
        response: { 200: ResponseCampaignImportListSchema, ...errorResponses(401, 403) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listOwnCampaignImportsController.handle(request)),
  );

  app.get(
    "/me/campaign-imports/:importId",
    {
      config: { cache: "private", permission },
      schema: {
        tags,
        operationId: "getOwnCampaignImport",
        description: "One import of a whole campaign: the parts that arrived, what the export holds (`preview.campaign`), how the build went.",
        security,
        params: RequestOwnCampaignImportParamsSchema,
        response: { 200: ResponseCampaignImportSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getOwnCampaignImportController.handle(request)),
  );

  app.put(
    "/me/campaign-imports/:importId/parts/:partNumber",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "uploadOwnCampaignImportPart",
        description: "Body: the bytes of one part as application/octet-stream, in the announced `partSizeBytes` (the last one the rest).",
        consumes: ["application/octet-stream"],
        security,
        params: RequestOwnCampaignImportPartParamsSchema,
        response: { 200: ResponseCampaignImportPartSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.uploadOwnCampaignImportPartController.handle(request)),
  );

  app.post(
    "/me/campaign-imports/:importId/complete",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "completeOwnCampaignImportUpload",
        description: "Joins the parts (409 with `missingParts` if some are missing); the worker reads what the export holds.",
        security,
        params: RequestOwnCampaignImportParamsSchema,
        response: { 202: ResponseCampaignImportSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.completeOwnCampaignImportUploadController.handle(request)),
  );

  app.post(
    "/me/campaign-imports/:importId/confirm",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "confirmOwnCampaignImport",
        description:
          "Creates the campaign with `name` and `rulesetId` (409 `campaignLimit` without a free place; the files must fit the account's space, 413) and has the worker build it. Only a checked import (409 `importNotChecked`).",
        security,
        params: RequestOwnCampaignImportParamsSchema,
        body: ConfirmOwnCampaignImportSchema,
        response: { 202: ResponseCampaignImportSchema, ...errorResponses(400, 401, 403, 404, 409, 413) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.confirmOwnCampaignImportController.handle(request)),
  );

  app.post(
    "/me/campaign-imports/:importId/resume",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "resumeOwnCampaignImport",
        description:
          "Goes on building the campaign of a paused import from where it stopped; 409 `importNotPaused` otherwise. The worker builds the rest.",
        security,
        params: RequestOwnCampaignImportParamsSchema,
        response: { 202: ResponseCampaignImportSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.resumeOwnCampaignImportController.handle(request)),
  );

  app.delete(
    "/me/campaign-imports/:importId",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "deleteOwnCampaignImport",
        description: "Drops an import of a whole campaign and its file; while the worker reads or builds it 409 `importRunning`. A built campaign stays.",
        security,
        params: RequestOwnCampaignImportParamsSchema,
        response: { 204: z.null(), ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteOwnCampaignImportController.handle(request)),
  );
}
