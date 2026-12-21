import type { FastifyInstance } from "fastify";

import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { RequestContentFrameParamsSchema } from "#src/modules/content-frame/domain/dto/RequestContentFrameDto";
import { ResponseContentAppearancesSchema } from "#src/modules/content-frame/domain/dto/ResponseContentAppearancesDto";
import { ResponseContentFrameSchema } from "#src/modules/content-frame/domain/dto/ResponseContentFrameDto";
import type { GetContentAppearancesController } from "#src/modules/content-frame/http/controller/GetContentAppearancesController";
import type { GetContentFrameController } from "#src/modules/content-frame/http/controller/GetContentFrameController";
import { CONTENT_FRAME_PERMISSIONS } from "#src/modules/content-frame/permissions/ContentFramePermissions";

const security = [{ bearerAuth: [] }] as const;
const tags = ["Content frame"];

/** What surrounds a piece of content in its window, for everybody who reads the content. */
export function registerContentFrameRoutes(
  app: FastifyInstance,
  controllers: {
    getContentFrameController: GetContentFrameController;
    getContentAppearancesController: GetContentAppearancesController;
  },
): void {
  app.get(
    "/campaigns/:campaignId/assets/:assetId/frame",
    {
      config: { permission: { key: CONTENT_FRAME_PERMISSIONS.read }, cache: "private" },
      schema: {
        tags,
        operationId: "getContentFrame",
        description:
          "Name, id, licence, language, origin and cover (with links) of one piece of content, in one answer for the window around it.",
        security,
        params: RequestContentFrameParamsSchema,
        response: { 200: ResponseContentFrameSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getContentFrameController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/assets/:assetId/appearances",
    {
      config: { permission: { key: CONTENT_FRAME_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "getContentAppearances",
        description: "The factions (of a person), quests, encounters and scenes the content appears in, as far as the viewer reads them.",
        security,
        params: RequestContentFrameParamsSchema,
        response: { 200: ResponseContentAppearancesSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getContentAppearancesController.handle(request)),
  );
}
