import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import {
  CreateOfficialReleaseSchema,
  OfficialReleaseSchema,
  OfficialWorkbenchSchema,
  RequestOfficialReleaseParamsSchema,
  RequestOfficialRulesetParamsSchema,
  ResponseOfficialChangesSchema,
  ResponseOfficialReleasesSchema,
  ResponseOfficialRulesetsSchema,
  SetUpWorkbenchSchema,
} from "#src/modules/official/domain/dto/OfficialDto";
import { CreateRulesetSchema } from "#src/modules/ruleset/domain/dto/CreateRulesetDto";
import { ResponseRulesetSchema } from "#src/modules/ruleset/domain/dto/ResponseRulesetDto";
import { UpdateRulesetSchema } from "#src/modules/ruleset/domain/dto/UpdateRulesetDto";
import type { CreateOfficialRulesetController } from "#src/modules/official/http/controller/CreateOfficialRulesetController";
import type { DeleteOfficialRulesetController } from "#src/modules/official/http/controller/DeleteOfficialRulesetController";
import type { UpdateOfficialRulesetController } from "#src/modules/official/http/controller/UpdateOfficialRulesetController";
import type { CreateOfficialReleaseController } from "#src/modules/official/http/controller/CreateOfficialReleaseController";
import type { GetOfficialChangesController } from "#src/modules/official/http/controller/GetOfficialChangesController";
import type { GetOfficialReleaseFileController } from "#src/modules/official/http/controller/GetOfficialReleaseFileController";
import type { ListOfficialReleasesController } from "#src/modules/official/http/controller/ListOfficialReleasesController";
import type { ListOfficialRulesetsController } from "#src/modules/official/http/controller/ListOfficialRulesetsController";
import type { SetUpWorkbenchController } from "#src/modules/official/http/controller/SetUpWorkbenchController";
import { OFFICIAL_PERMISSIONS } from "#src/modules/official/permissions/OfficialPermissions";

const security = [{ bearerAuth: [] }] as const;
const tags = ["Official content"];

type OfficialControllers = {
  listOfficialRulesets: ListOfficialRulesetsController;
  setUpWorkbench: SetUpWorkbenchController;
  listOfficialReleases: ListOfficialReleasesController;
  createOfficialRelease: CreateOfficialReleaseController;
  getOfficialChanges: GetOfficialChangesController;
  getOfficialReleaseFile: GetOfficialReleaseFileController;
  createOfficialRuleset: CreateOfficialRulesetController;
  updateOfficialRuleset: UpdateOfficialRulesetController;
  deleteOfficialRuleset: DeleteOfficialRulesetController;
};

export function registerOfficialRoutes(app: FastifyInstance, controllers: OfficialControllers): void {
  const permission = { key: OFFICIAL_PERMISSIONS.manage };

  app.get(
    "/official/rulesets",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "listOfficialRulesets",
        description: "Every ruleset with its official workbench (administrators).",
        security,
        response: { 200: ResponseOfficialRulesetsSchema, ...errorResponses(401, 403) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listOfficialRulesets.handle(request)),
  );

  app.post(
    "/official/workbenches",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "setUpOfficialWorkbench",
        description:
          "Sets up a ruleset's workbench with its official package (administrators); 409 `workbenchExists`.",
        security,
        body: SetUpWorkbenchSchema,
        response: { 201: OfficialWorkbenchSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.setUpWorkbench.handle(request)),
  );

  app.get(
    "/official/rulesets/:rulesetId/releases",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "listOfficialReleases",
        description: "The official versions of a ruleset, newest first (administrators).",
        security,
        params: RequestOfficialRulesetParamsSchema,
        response: { 200: ResponseOfficialReleasesSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listOfficialReleases.handle(request)),
  );

  app.post(
    "/official/rulesets/:rulesetId/releases",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "createOfficialRelease",
        description:
          "Releases the next official version from the ruleset's workbench and offers it to campaigns holding an older one (administrators); 409 `labelTaken`, `noOfficialContent`.",
        security,
        params: RequestOfficialRulesetParamsSchema,
        body: CreateOfficialReleaseSchema,
        response: { 201: OfficialReleaseSchema, ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createOfficialRelease.handle(request)),
  );

  app.get(
    "/official/rulesets/:rulesetId/changes",
    {
      config: { cache: "private", permission },
      schema: {
        tags,
        operationId: "getOfficialChanges",
        description: "What the next official version would change, compared with the newest one (administrators).",
        security,
        params: RequestOfficialRulesetParamsSchema,
        response: { 200: ResponseOfficialChangesSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getOfficialChanges.handle(request)),
  );

  app.get(
    "/official/releases/:releaseId/file",
    {
      config: { cache: "private", permission },
      schema: {
        tags,
        operationId: "getOfficialReleaseFile",
        description: "The file of a ready official version (`application/zip`, administrators).",
        security,
        params: RequestOfficialReleaseParamsSchema,
        response: errorResponses(400, 401, 403, 404),
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getOfficialReleaseFile.handle(request)),
  );

  app.post(
    "/official/rulesets",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "createOfficialRuleset",
        description: "Creates a ruleset with its progressions (administrators); 409 for a taken code.",
        security,
        body: CreateRulesetSchema,
        response: { 201: ResponseRulesetSchema, ...errorResponses(400, 401, 403, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createOfficialRuleset.handle(request)),
  );

  app.patch(
    "/official/rulesets/:rulesetId",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "updateOfficialRuleset",
        description: "Changes a ruleset (administrators); `expectedVersion`, a stale one is 412.",
        security,
        params: RequestOfficialRulesetParamsSchema,
        body: UpdateRulesetSchema,
        response: {
          200: ResponseRulesetSchema.extend({ merged: z.array(z.string()) }),
          ...errorResponses(400, 401, 403, 404, 409, 412),
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateOfficialRuleset.handle(request)),
  );

  app.delete(
    "/official/rulesets/:rulesetId",
    {
      config: { permission },
      schema: {
        tags,
        operationId: "deleteOfficialRuleset",
        description:
          "Deletes a ruleset and its workbench (administrators); 409 `rulesetInUse` with `campaigns`/`content` while anything names it.",
        security,
        params: RequestOfficialRulesetParamsSchema,
        response: { 204: z.null(), ...errorResponses(400, 401, 403, 404, 409) },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteOfficialRuleset.handle(request)),
  );
}
