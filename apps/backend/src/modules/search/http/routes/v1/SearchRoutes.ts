import type { FastifyInstance } from "fastify";

import { errorResponseDto } from "#core/http/dto";
import { sendHttpResponse } from "#core/http/httpResponse";
import { ASSETS_PERMISSIONS } from "#src/modules/assets/permissions/AssetsPermissions";
import {
  RequestSearchParamsSchema,
  RequestSearchQuerySchema,
} from "#src/modules/search/domain/dto/RequestSearchDto";
import { ResponseSearchSchema } from "#src/modules/search/domain/dto/ResponseSearchDto";
import type { SearchCampaignController } from "#src/modules/search/http/controller/SearchCampaignController";
import type { GlobalSearchController } from "#src/modules/search/http/controller/GlobalSearchController";
import { RequestGlobalSearchQuerySchema, ResponseGlobalSearchSchema } from "#src/modules/search/domain/dto/GlobalSearchDto";
import { CAMPAIGNS_PERMISSIONS } from "#src/modules/campaigns/permissions/CampaignsPermissions";

const security = [{ bearerAuth: [] }] as const;

export function registerSearchRoutes(
  app: FastifyInstance,
  controllers: { searchCampaignController: SearchCampaignController; globalSearchController: GlobalSearchController },
): void {
  app.get(
    "/search",
    {
      // Everyone who may list their campaigns may search them and the people in them.
      config: { permission: { key: CAMPAIGNS_PERMISSIONS.read } },
      schema: {
        tags: ["Search"],
        operationId: "searchEverywhere",
        description:
          "The general search: own campaigns by name or member (saying which) and the people of shared campaigns. Content follows kind by kind.",
        security,
        querystring: RequestGlobalSearchQuerySchema,
        response: {
          200: ResponseGlobalSearchSchema,
          400: errorResponseDto,
          401: errorResponseDto,
          403: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.globalSearchController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/search",
    {
      // Reading content is the right; which content each member finds is ContentAccess's decision.
      config: { permission: { key: ASSETS_PERMISSIONS.read } },
      schema: {
        tags: ["Search"],
        operationId: "searchCampaign",
        description:
          "Finds readable content by name, tag or summary (case, accents and small typos don't matter). `types` is a comma list of asset types.",
        security,
        params: RequestSearchParamsSchema,
        querystring: RequestSearchQuerySchema,
        response: {
          200: ResponseSearchSchema,
          400: errorResponseDto,
          401: errorResponseDto,
          403: errorResponseDto,
          404: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.searchCampaignController.handle(request)),
  );
}
