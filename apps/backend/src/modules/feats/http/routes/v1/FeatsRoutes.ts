import type { FastifyInstance } from "fastify";

import { READS_ONLY } from "#core/campaign/campaignWrites";
import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { ResponseAssetUsagesSchema } from "#src/modules/asset-links/index";
import { CreateFeatSchema, ForkFeatSchema } from "#src/modules/feats/domain/dto/CreateFeatDto";
import {
  EligibilityCheckSchema,
  RequestCampaignFeatParamsSchema,
  RequestCampaignFeatsParamsSchema,
  RequestCampaignFeatsQuerySchema,
  RequestFeatCatalogQuerySchema,
  RequestSystemFeatParamsSchema,
  RequestSystemFeatsQuerySchema,
  ResolveFeatSchema,
} from "#src/modules/feats/domain/dto/RequestFeatDto";
import {
  ResponseFeatCategoriesSchema,
  ResponseFeatChoicesSchema,
  ResponseFeatEligibilitySchema,
  ResponseFeatFeaturesSchema,
  ResponseFeatFullSchema,
  ResponseFeatListSchema,
  ResponseFeatPrerequisitesSchema,
  ResponseFeatResolutionSchema,
  ResponseFeatSchema,
  ResponseFeatValidationSchema,
  ResponseUpdateFeatSchema,
} from "#src/modules/feats/domain/dto/ResponseFeatDto";
import {
  FeatLifecycleCommandSchema,
  UpdateFeatSchema,
} from "#src/modules/feats/domain/dto/UpdateFeatDto";
import type { CheckFeatEligibilityController } from "#src/modules/feats/http/controller/CheckFeatEligibilityController";
import type { CreateFeatController } from "#src/modules/feats/http/controller/CreateFeatController";
import type { DeleteFeatController } from "#src/modules/feats/http/controller/DeleteFeatController";
import type { ForkFeatController } from "#src/modules/feats/http/controller/ForkFeatController";
import type { GetFeatCategoriesController } from "#src/modules/feats/http/controller/GetFeatCategoriesController";
import type { GetFeatController } from "#src/modules/feats/http/controller/GetFeatController";
import type { GetFeatSectionController } from "#src/modules/feats/http/controller/GetFeatSectionController";
import type { ListCampaignFeatsController } from "#src/modules/feats/http/controller/ListCampaignFeatsController";
import type { ListFeatCatalogController } from "#src/modules/feats/http/controller/ListFeatCatalogController";
import type { ListSystemFeatsController } from "#src/modules/feats/http/controller/ListSystemFeatsController";
import type { ResolveFeatController } from "#src/modules/feats/http/controller/ResolveFeatController";
import type { RestoreFeatController } from "#src/modules/feats/http/controller/RestoreFeatController";
import type { UpdateFeatController } from "#src/modules/feats/http/controller/UpdateFeatController";
import type { ValidateFeatController } from "#src/modules/feats/http/controller/ValidateFeatController";
import { FEATS_PERMISSIONS } from "#src/modules/feats/permissions/FeatsPermissions";

type FeatsRouteControllers = {
  listCampaignFeatsController: ListCampaignFeatsController;
  listFeatCatalogController: ListFeatCatalogController;
  listSystemFeatsController: ListSystemFeatsController;
  getCampaignFeatController: GetFeatController;
  getCatalogFeatController: GetFeatController;
  getSystemFeatController: GetFeatController;
  getFeatCategoriesController: GetFeatCategoriesController;
  getFeatPrerequisitesController: GetFeatSectionController;
  getFeatChoicesController: GetFeatSectionController;
  getFeatFeaturesController: GetFeatSectionController;
  getCampaignFeatUsagesController: GetFeatSectionController;
  getCatalogFeatUsagesController: GetFeatSectionController;
  checkFeatEligibilityController: CheckFeatEligibilityController;
  resolveFeatController: ResolveFeatController;
  forkFeatController: ForkFeatController;
  createFeatController: CreateFeatController;
  updateFeatController: UpdateFeatController;
  deleteFeatController: DeleteFeatController;
  restoreFeatController: RestoreFeatController;
  validateFeatController: ValidateFeatController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Feats"];

const readErrorResponses = errorResponses(400, 401, 403, 404);

/** Reads answer 409 when the stored definition no longer parses. */
const definitionReadErrorResponses = errorResponses(400, 401, 403, 404, 409);

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

const campaignRead = { key: FEATS_PERMISSIONS.read, hideAsNotFoundForPlayers: true };
const campaignUsages = { key: FEATS_PERMISSIONS.readUsages, hideAsNotFoundForPlayers: true };
const campaignEligibility = {
  key: FEATS_PERMISSIONS.checkEligibility,
  hideAsNotFoundForPlayers: true,
};

/**
 * Custom feats under `/campaigns/:campaignId/feats`, the catalog of everything a campaign may
 * choose under `/campaigns/:campaignId/catalog/feats` (with sections, the eligibility check and
 * the resolution of choices), global feats under `/feats`. Global feats use the same permissions;
 * the use case only lets administrators change them. The parts of a definition are replaced with
 * `PATCH`, there are no separate routes per part.
 */
export function registerFeatsRoutes(app: FastifyInstance, controllers: FeatsRouteControllers): void {
  // ---------------------------------------------------------------------------
  // Custom feats of a campaign
  // ---------------------------------------------------------------------------

  app.get(
    "/campaigns/:campaignId/feats",
    {
      config: { permission: campaignRead },
      schema: {
        tags,
        operationId: "listCampaignFeats",
        security,
        params: RequestCampaignFeatsParamsSchema,
        querystring: RequestCampaignFeatsQuerySchema,
        response: { 200: ResponseFeatListSchema, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listCampaignFeatsController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/feats",
    {
      config: { permission: { key: FEATS_PERMISSIONS.create } },
      schema: {
        tags,
        operationId: "createCampaignFeat",
        security,
        params: RequestCampaignFeatsParamsSchema,
        body: CreateFeatSchema,
        response: { 201: ResponseFeatFullSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createFeatController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/feats/:featId",
    {
      config: { permission: campaignRead },
      schema: {
        tags,
        operationId: "getCampaignFeat",
        security,
        params: RequestCampaignFeatParamsSchema,
        response: { 200: ResponseFeatSchema, ...definitionReadErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getCampaignFeatController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/feats/:featId",
    {
      config: { permission: { key: FEATS_PERMISSIONS.update } },
      schema: {
        tags,
        operationId: "updateCampaignFeat",
        security,
        params: RequestCampaignFeatParamsSchema,
        body: UpdateFeatSchema,
        response: { 200: ResponseUpdateFeatSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateFeatController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/feats/:featId",
    {
      config: { permission: { key: FEATS_PERMISSIONS.delete } },
      schema: {
        tags,
        operationId: "deleteCampaignFeat",
        security,
        params: RequestCampaignFeatParamsSchema,
        querystring: FeatLifecycleCommandSchema,
        response: { 200: ResponseFeatFullSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteFeatController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/feats/:featId/restore",
    {
      config: { permission: { key: FEATS_PERMISSIONS.restore } },
      schema: {
        tags,
        operationId: "restoreCampaignFeat",
        security,
        params: RequestCampaignFeatParamsSchema,
        body: FeatLifecycleCommandSchema,
        response: { 200: ResponseFeatFullSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.restoreFeatController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/feats/:featId/validate",
    {
      config: { permission: { key: FEATS_PERMISSIONS.validate }, whileReadOnly: READS_ONLY },
      schema: {
        tags,
        operationId: "validateCampaignFeat",
        security,
        params: RequestCampaignFeatParamsSchema,
        response: { 200: ResponseFeatValidationSchema, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.validateFeatController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/feats/:featId/usages",
    {
      config: { permission: campaignUsages },
      schema: {
        tags,
        operationId: "getCampaignFeatUsages",
        security,
        params: RequestCampaignFeatParamsSchema,
        response: { 200: ResponseAssetUsagesSchema, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getCampaignFeatUsagesController.handle(request)),
  );

  // ---------------------------------------------------------------------------
  // Catalog of a campaign
  // ---------------------------------------------------------------------------

  app.get(
    "/campaigns/:campaignId/catalog/feats",
    {
      config: { permission: campaignRead },
      schema: {
        tags,
        operationId: "listFeatCatalog",
        security,
        params: RequestCampaignFeatsParamsSchema,
        querystring: RequestFeatCatalogQuerySchema,
        response: { 200: ResponseFeatListSchema, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listFeatCatalogController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/catalog/feats/categories",
    {
      config: { permission: campaignRead },
      schema: {
        tags,
        operationId: "getFeatCategories",
        security,
        params: RequestCampaignFeatsParamsSchema,
        response: { 200: ResponseFeatCategoriesSchema, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getFeatCategoriesController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/catalog/feats/:featId",
    {
      config: { permission: campaignRead },
      schema: {
        tags,
        operationId: "getCatalogFeat",
        security,
        params: RequestCampaignFeatParamsSchema,
        response: { 200: ResponseFeatSchema, ...definitionReadErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getCatalogFeatController.handle(request)),
  );

  const sections = [
    ["prerequisites", "Prerequisites", ResponseFeatPrerequisitesSchema, controllers.getFeatPrerequisitesController],
    ["choices", "Choices", ResponseFeatChoicesSchema, controllers.getFeatChoicesController],
    ["features", "Features", ResponseFeatFeaturesSchema, controllers.getFeatFeaturesController],
  ] as const;

  for (const [path, name, response, controller] of sections) {
    app.get(
      `/campaigns/:campaignId/catalog/feats/:featId/${path}`,
      {
        config: { permission: campaignRead },
        schema: {
          tags,
          operationId: `getCatalogFeat${name}`,
          security,
          params: RequestCampaignFeatParamsSchema,
          response: { 200: response, ...definitionReadErrorResponses },
        },
      },
      async (request, reply) => sendHttpResponse(reply, await controller.handle(request)),
    );
  }

  app.get(
    "/campaigns/:campaignId/catalog/feats/:featId/usages",
    {
      config: { permission: campaignUsages },
      schema: {
        tags,
        operationId: "getCatalogFeatUsages",
        security,
        params: RequestCampaignFeatParamsSchema,
        response: { 200: ResponseAssetUsagesSchema, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getCatalogFeatUsagesController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/catalog/feats/:featId/eligibility-check",
    {
      config: { permission: campaignEligibility, whileReadOnly: READS_ONLY },
      schema: {
        tags,
        operationId: "checkFeatEligibility",
        security,
        params: RequestCampaignFeatParamsSchema,
        body: EligibilityCheckSchema,
        response: { 200: ResponseFeatEligibilitySchema, ...definitionReadErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.checkFeatEligibilityController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/catalog/feats/:featId/resolve",
    {
      config: { permission: campaignEligibility, whileReadOnly: READS_ONLY },
      schema: {
        tags,
        operationId: "resolveFeat",
        security,
        params: RequestCampaignFeatParamsSchema,
        body: ResolveFeatSchema,
        response: { 200: ResponseFeatResolutionSchema, ...definitionReadErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.resolveFeatController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/catalog/feats/:featId/fork",
    {
      config: { permission: { key: FEATS_PERMISSIONS.fork } },
      schema: {
        tags,
        operationId: "forkFeat",
        security,
        params: RequestCampaignFeatParamsSchema,
        body: ForkFeatSchema,
        response: { 201: ResponseFeatFullSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.forkFeatController.handle(request)),
  );

  // ---------------------------------------------------------------------------
  // Global feats
  // ---------------------------------------------------------------------------

  app.get(
    "/feats",
    {
      config: { permission: { key: FEATS_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "listSystemFeats",
        security,
        querystring: RequestSystemFeatsQuerySchema,
        response: { 200: ResponseFeatListSchema, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listSystemFeatsController.handle(request)),
  );

  app.post(
    "/feats",
    {
      config: { permission: { key: FEATS_PERMISSIONS.create } },
      schema: {
        tags,
        operationId: "createSystemFeat",
        security,
        body: CreateFeatSchema,
        response: { 201: ResponseFeatFullSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createFeatController.handle(request)),
  );

  app.get(
    "/feats/:featId",
    {
      config: { permission: { key: FEATS_PERMISSIONS.read } },
      schema: {
        tags,
        operationId: "getSystemFeat",
        security,
        params: RequestSystemFeatParamsSchema,
        response: { 200: ResponseFeatSchema, ...definitionReadErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getSystemFeatController.handle(request)),
  );

  app.patch(
    "/feats/:featId",
    {
      config: { permission: { key: FEATS_PERMISSIONS.update } },
      schema: {
        tags,
        operationId: "updateSystemFeat",
        security,
        params: RequestSystemFeatParamsSchema,
        body: UpdateFeatSchema,
        response: { 200: ResponseUpdateFeatSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateFeatController.handle(request)),
  );

  app.delete(
    "/feats/:featId",
    {
      config: { permission: { key: FEATS_PERMISSIONS.delete } },
      schema: {
        tags,
        operationId: "deleteSystemFeat",
        security,
        params: RequestSystemFeatParamsSchema,
        querystring: FeatLifecycleCommandSchema,
        response: { 200: ResponseFeatFullSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteFeatController.handle(request)),
  );

  app.post(
    "/feats/:featId/restore",
    {
      config: { permission: { key: FEATS_PERMISSIONS.restore } },
      schema: {
        tags,
        operationId: "restoreSystemFeat",
        security,
        params: RequestSystemFeatParamsSchema,
        body: FeatLifecycleCommandSchema,
        response: { 200: ResponseFeatFullSchema, ...writeErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.restoreFeatController.handle(request)),
  );

  app.post(
    "/feats/:featId/validate",
    {
      config: { permission: { key: FEATS_PERMISSIONS.validate } },
      schema: {
        tags,
        operationId: "validateSystemFeat",
        security,
        params: RequestSystemFeatParamsSchema,
        response: { 200: ResponseFeatValidationSchema, ...readErrorResponses },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.validateFeatController.handle(request)),
  );
}
