import type { FastifyInstance } from "fastify";

import { READS_ONLY } from "#core/campaign/campaignWrites";
import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import {
  RequestContentOriginsSchema,
  RequestContentUpdateParamsSchema,
  RequestContentUpdatesParamsSchema,
  RequestOfficialContentSchema,
  RequestOfficialEntriesQuerySchema,
  ResponseOfficialEntriesSchema,
} from "#src/modules/import-export/domain/dto/RequestContentUpdateDto";
import { ResponseCampaignImportSchema } from "#src/modules/import-export/domain/dto/ResponseCampaignImportDto";
import {
  ResponseContentOriginsSchema,
  ResponseContentUpdateListSchema,
} from "#src/modules/import-export/domain/dto/ResponseContentUpdateDto";
import type { ListContentOriginsController } from "#src/modules/import-export/http/controller/ListContentOriginsController";
import type { ListContentUpdatesController } from "#src/modules/import-export/http/controller/ListContentUpdatesController";
import type { StartContentUpdateController } from "#src/modules/import-export/http/controller/StartContentUpdateController";
import type { ListOfficialEntriesController } from "#src/modules/import-export/http/controller/ListOfficialEntriesController";
import type { StartOfficialContentController } from "#src/modules/import-export/http/controller/StartOfficialContentController";
import { IMPORT_EXPORT_PERMISSIONS } from "#src/modules/import-export/permissions/ImportExportPermissions";

type ContentUpdatesRouteControllers = {
  listContentUpdatesController: ListContentUpdatesController;
  startContentUpdateController: StartContentUpdateController;
  startOfficialContentController: StartOfficialContentController;
  listOfficialEntriesController: ListOfficialEntriesController;
  listContentOriginsController: ListContentOriginsController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Import and export"];

/**
 * Packages a campaign took over (the official package, marketplace packages) and their updates:
 * game masters and editors see what is held and start an update, an import checked and confirmed
 * like any. Where single pieces of content came from is open to every member.
 */
export function registerContentUpdatesRoutes(app: FastifyInstance, controllers: ContentUpdatesRouteControllers): void {
  app.get(
    "/campaigns/:campaignId/content-updates",
    {
      config: { permission: { key: IMPORT_EXPORT_PERMISSIONS.import } },
      schema: {
        tags,
        operationId: "listContentUpdates",
        description: "The packages the campaign took over with the version held and a newer one when there is.",
        security,
        params: RequestContentUpdatesParamsSchema,
        response: { 200: ResponseContentUpdateListSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listContentUpdatesController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/content-updates/:installId",
    {
      config: { permission: { key: IMPORT_EXPORT_PERMISSIONS.import } },
      schema: {
        tags,
        operationId: "startContentUpdate",
        description:
          "Starts updating a package to its newest version: an import of that version the worker checks against the version held and the campaign's own changes (409 `noUpdate`, `importRunning`).",
        security,
        params: RequestContentUpdateParamsSchema,
        response: { 202: ResponseCampaignImportSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.startContentUpdateController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/official-content",
    {
      config: { permission: { key: IMPORT_EXPORT_PERMISSIONS.import } },
      schema: {
        tags,
        operationId: "listOfficialContentEntries",
        description:
          "One kind of the official content of the campaign's ruleset by name (from its workbench, as it is now), each with whether the campaign holds a copy already: what `assetIds` of `POST …/official-content` choose from.",
        security,
        params: RequestContentUpdatesParamsSchema,
        querystring: RequestOfficialEntriesQuerySchema,
        response: { 200: ResponseOfficialEntriesSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listOfficialEntriesController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/official-content",
    {
      config: { permission: { key: IMPORT_EXPORT_PERMISSIONS.import } },
      schema: {
        tags,
        operationId: "startOfficialContent",
        description:
          "Takes the official content of the campaign's ruleset over, all of it, one `kind` or the pieces `assetIds` names (official ids), with what it names: an import of the newest official version (without one of the content as it is now), checked and confirmed like a package; what the campaign holds already is left as it is (409 `noOfficialContent`, `importRunning`).",
        security,
        params: RequestContentUpdatesParamsSchema,
        body: RequestOfficialContentSchema,
        response: { 202: ResponseCampaignImportSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.startOfficialContentController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/content-origins",
    {
      config: { permission: { key: IMPORT_EXPORT_PERMISSIONS.origins }, whileReadOnly: READS_ONLY },
      schema: {
        tags,
        operationId: "listContentOrigins",
        description:
          "Where readable content of the campaign came from (official package or marketplace package, with the version); `changed` for game masters and editors.",
        security,
        params: RequestContentUpdatesParamsSchema,
        body: RequestContentOriginsSchema,
        response: { 200: ResponseContentOriginsSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listContentOriginsController.handle(request)),
  );
}
