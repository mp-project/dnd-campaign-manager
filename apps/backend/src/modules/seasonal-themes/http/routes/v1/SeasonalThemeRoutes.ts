import type { FastifyInstance } from "fastify";

import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { ResponseSeasonalThemeSchema } from "#src/modules/seasonal-themes/domain/dto/ResponseSeasonalThemeDto";
import type { GetSeasonalThemeController } from "#src/modules/seasonal-themes/http/controller/GetSeasonalThemeController";

const tags = ["Seasonal themes"];

export function registerSeasonalThemeRoutes(
  app: FastifyInstance,
  controllers: { getSeasonalThemeController: GetSeasonalThemeController },
): void {
  app.get(
    "/seasonal-theme",
    {
      config: { public: "seasonal decoration of the public pages, asked for before anybody signs in" },
      schema: {
        tags,
        operationId: "getSeasonalTheme",
        response: { 200: ResponseSeasonalThemeSchema, ...errorResponses(429) },
      },
    },
    async (_request, reply) => sendHttpResponse(reply, await controllers.getSeasonalThemeController.handle()),
  );
}
