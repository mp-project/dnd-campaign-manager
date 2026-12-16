import type { FastifyInstance } from "fastify";

import { errorResponseDto } from "#core/http/dto";
import { sendHttpResponse } from "#core/http/httpResponse";
import {
  RequestRulesetListQuerySchema,
  RequestRulesetParamsSchema,
} from "#src/modules/ruleset/domain/dto/RequestRulesetDto";
import {
  ResponseRulesetListSchema,
  ResponseRulesetSchema,
} from "#src/modules/ruleset/domain/dto/ResponseRulesetDto";
import { RULESET_PERMISSIONS } from "#src/modules/ruleset/permissions/RulesetPermissions";
import { GetRulesetByIdController } from "#src/modules/ruleset/http/controller/GetRulesetByIdController";
import { ListRulesetsController } from "#src/modules/ruleset/http/controller/ListRulesetsController";

type RulesetRouteControllers = {
  listRulesetsController: ListRulesetsController;
  getRulesetByIdController: GetRulesetByIdController;
};

const tags = ["Rulesets"];
const security = [{ bearerAuth: [] }] as const;

export function registerRulesetRoutes(
  app: FastifyInstance,
  controllers: RulesetRouteControllers,
): void {
  app.get(
    "/ruleset",
    {
      config: {
        cache: "static",
        permission: { key: RULESET_PERMISSIONS.read },
      },
      schema: {
        tags,
        operationId: "listRulesets",
        security,
        querystring: RequestRulesetListQuerySchema,
        response: {
          200: ResponseRulesetListSchema,
          400: errorResponseDto,
          401: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listRulesetsController.handle(request)),
  );

  app.get(
    "/ruleset/:rulesetId",
    {
      config: {
        cache: "static",
        permission: { key: RULESET_PERMISSIONS.read },
      },
      schema: {
        tags,
        operationId: "getRulesetById",
        security,
        params: RequestRulesetParamsSchema,
        response: {
          200: ResponseRulesetSchema,
          401: errorResponseDto,
          404: errorResponseDto,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getRulesetByIdController.handle(request)),
  );
}
