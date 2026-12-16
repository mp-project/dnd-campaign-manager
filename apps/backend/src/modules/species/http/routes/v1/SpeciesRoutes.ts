import { z } from "zod";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { ZodType } from "zod";

import { READS_ONLY } from "#core/campaign/campaignWrites";
import { errorResponses } from "#core/http/errorResponses";
import { type IHttpResponse, sendHttpResponse } from "#core/http/httpResponse";
import { ResponseAssetUsagesSchema } from "#src/modules/asset-links/index";
import {
  CreateSpeciesSchema,
  CreateSpeciesVariantSchema,
  ForkSpeciesSchema,
} from "#src/modules/species/domain/dto/CreateSpeciesDto";
import {
  RequestCampaignSpeciesListParamsSchema,
  RequestCampaignSpeciesParamsSchema,
  RequestCampaignSpeciesQuerySchema,
  RequestSpeciesCatalogQuerySchema,
  RequestSpeciesVariantParamsSchema,
  SpeciesSelectionSchema,
} from "#src/modules/species/domain/dto/RequestSpeciesDto";
import {
  ResponseSpeciesCreationOptionsSchema,
  ResponseSpeciesFeaturesSchema,
  ResponseSpeciesFullSchema,
  ResponseSpeciesListSchema,
  ResponseSpeciesSchema,
  ResponseSpeciesSelectionSchema,
  ResponseUpdateSpeciesSchema,
  ResponseValidationSchema,
} from "#src/modules/species/domain/dto/ResponseSpeciesDto";
import {
  ResponseSpeciesVariantFullSchema,
  ResponseSpeciesVariantListSchema,
  ResponseSpeciesVariantSchema,
  ResponseUpdateSpeciesVariantSchema,
} from "#src/modules/species/domain/dto/ResponseSpeciesVariantDto";
import {
  SpeciesLifecycleCommandSchema,
  UpdateSpeciesSchema,
  UpdateSpeciesVariantSchema,
} from "#src/modules/species/domain/dto/UpdateSpeciesDto";
import type { CreateSpeciesController } from "#src/modules/species/http/controller/CreateSpeciesController";
import type { CreateSpeciesVariantController } from "#src/modules/species/http/controller/CreateSpeciesVariantController";
import type { DeleteSpeciesController } from "#src/modules/species/http/controller/DeleteSpeciesController";
import type { DeleteSpeciesVariantController } from "#src/modules/species/http/controller/DeleteSpeciesVariantController";
import type { PurgeSpeciesVariantController } from "#src/modules/species/http/controller/PurgeSpeciesVariantController";
import type { ForkSpeciesController } from "#src/modules/species/http/controller/ForkSpeciesController";
import type { GetSpeciesController } from "#src/modules/species/http/controller/GetSpeciesController";
import type { GetSpeciesCreationOptionsController } from "#src/modules/species/http/controller/GetSpeciesCreationOptionsController";
import type { GetSpeciesFeaturesController } from "#src/modules/species/http/controller/GetSpeciesFeaturesController";
import type { GetSpeciesUsagesController } from "#src/modules/species/http/controller/GetSpeciesUsagesController";
import type { GetSpeciesVariantController } from "#src/modules/species/http/controller/GetSpeciesVariantController";
import type { ListCampaignSpeciesController } from "#src/modules/species/http/controller/ListCampaignSpeciesController";
import type { ListSpeciesCatalogController } from "#src/modules/species/http/controller/ListSpeciesCatalogController";
import type { ListSpeciesVariantsController } from "#src/modules/species/http/controller/ListSpeciesVariantsController";
import type { ResolveSpeciesSelectionController } from "#src/modules/species/http/controller/ResolveSpeciesSelectionController";
import type { RestoreSpeciesController } from "#src/modules/species/http/controller/RestoreSpeciesController";
import type { RestoreSpeciesVariantController } from "#src/modules/species/http/controller/RestoreSpeciesVariantController";
import type { UpdateSpeciesController } from "#src/modules/species/http/controller/UpdateSpeciesController";
import type { UpdateSpeciesVariantController } from "#src/modules/species/http/controller/UpdateSpeciesVariantController";
import type { ValidateSpeciesController } from "#src/modules/species/http/controller/ValidateSpeciesController";
import type { ValidateSpeciesVariantController } from "#src/modules/species/http/controller/ValidateSpeciesVariantController";
import { SPECIES_PERMISSIONS } from "#src/modules/species/permissions/SpeciesPermissions";

/** Controllers that exist once per read mode: custom (`campaign`) and `catalog`. */
type PerMode<T> = { campaign: T; catalog: T };

type SpeciesRouteControllers = {
  listCampaignSpeciesController: ListCampaignSpeciesController;
  listSpeciesCatalogController: ListSpeciesCatalogController;
  getSpeciesControllers: PerMode<GetSpeciesController>;
  listVariantsControllers: PerMode<ListSpeciesVariantsController>;
  getVariantControllers: PerMode<GetSpeciesVariantController>;
  createSpeciesController: CreateSpeciesController;
  updateSpeciesController: UpdateSpeciesController;
  deleteSpeciesController: DeleteSpeciesController;
  restoreSpeciesController: RestoreSpeciesController;
  validateSpeciesController: ValidateSpeciesController;
  createVariantController: CreateSpeciesVariantController;
  updateVariantController: UpdateSpeciesVariantController;
  deleteVariantController: DeleteSpeciesVariantController;
  purgeVariantController: PurgeSpeciesVariantController;
  restoreVariantController: RestoreSpeciesVariantController;
  validateVariantController: ValidateSpeciesVariantController;
  getFeaturesController: GetSpeciesFeaturesController;
  getCreationOptionsController: GetSpeciesCreationOptionsController;
  resolveSelectionController: ResolveSpeciesSelectionController;
  getCampaignUsagesController: GetSpeciesUsagesController;
  getCatalogUsagesController: GetSpeciesUsagesController;
  forkSpeciesController: ForkSpeciesController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Species"];

const readErrorResponses = errorResponses(400, 401, 403, 404);

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

const campaignRead = { key: SPECIES_PERMISSIONS.read, hideAsNotFoundForPlayers: true };
const campaignUsages = { key: SPECIES_PERMISSIONS.readUsages, hideAsNotFoundForPlayers: true };

type Handler = (request: FastifyRequest) => Promise<IHttpResponse<unknown>>;

type RouteSpec = {
  /** Runs while the campaign is read-only too (`#core/campaign/campaignWrites`). */
  whileReadOnly?: string;
  method: "GET" | "POST" | "PATCH" | "DELETE";
  url: string;
  operationId: string;
  permission: { key: string; hideAsNotFoundForPlayers?: boolean };
  params?: ZodType | undefined;
  querystring?: ZodType;
  body?: ZodType;
  /** Status code and schema of the success response. */
  success: [200 | 201 | 204, ZodType];
  write?: boolean;
  handler: Handler;
};

function route(app: FastifyInstance, spec: RouteSpec): void {
  const [status, response] = spec.success;

  app.route({
    method: spec.method,
    url: spec.url,
    config: { permission: spec.permission, ...(spec.whileReadOnly ? { whileReadOnly: spec.whileReadOnly } : {}) },
    schema: {
      tags,
      operationId: spec.operationId,
      security,
      ...(spec.params ? { params: spec.params } : {}),
      ...(spec.querystring ? { querystring: spec.querystring } : {}),
      ...(spec.body ? { body: spec.body } : {}),
      response: {
        [status]: response,
        ...(spec.write ? writeErrorResponses : readErrorResponses),
      },
    },
    handler: async (request, reply) => sendHttpResponse(reply, await spec.handler(request)),
  });
}

/**
 * Custom species under `/campaigns/:campaignId/species` and the catalog of everything a campaign
 * may choose under `/campaigns/:campaignId/catalog/species` (with variants, features, creation
 * options, usages and the resolution of a selection). Variants are nested under their species.
 */
export function registerSpeciesRoutes(app: FastifyInstance, controllers: SpeciesRouteControllers): void {
  const base = "/campaigns/:campaignId/species";
  const item = `${base}/:speciesId`;
  const variant = `${item}/variants/:variantId`;
  const params = RequestCampaignSpeciesParamsSchema;
  const variantParams = RequestSpeciesVariantParamsSchema;
  const write = (key: string) => ({ key });

  // ---------------------------------------------------------------------------
  // Custom species of a campaign: CRUD for species and variants
  // ---------------------------------------------------------------------------

  route(app, {
    method: "GET",
    url: base,
    operationId: "listCampaignSpecies",
    permission: campaignRead,
    params: RequestCampaignSpeciesListParamsSchema,
    querystring: RequestCampaignSpeciesQuerySchema,
    success: [200, ResponseSpeciesListSchema],
    handler: controllers.listCampaignSpeciesController.handle,
  });
  route(app, {
    method: "POST",
    url: base,
    operationId: "createCampaignSpecies",
    permission: write(SPECIES_PERMISSIONS.create),
    params: RequestCampaignSpeciesListParamsSchema,
    body: CreateSpeciesSchema,
    success: [201, ResponseSpeciesFullSchema],
    write: true,
    handler: controllers.createSpeciesController.handle,
  });
  route(app, {
    method: "GET",
    url: item,
    operationId: "getCampaignSpecies",
    permission: campaignRead,
    params,
    success: [200, ResponseSpeciesSchema],
    handler: controllers.getSpeciesControllers.campaign.handle,
  });
  route(app, {
    method: "PATCH",
    url: item,
    operationId: "updateCampaignSpecies",
    permission: write(SPECIES_PERMISSIONS.update),
    params,
    body: UpdateSpeciesSchema,
    success: [200, ResponseUpdateSpeciesSchema],
    write: true,
    handler: controllers.updateSpeciesController.handle,
  });
  route(app, {
    method: "DELETE",
    url: item,
    operationId: "deleteCampaignSpecies",
    permission: write(SPECIES_PERMISSIONS.delete),
    params,
    querystring: SpeciesLifecycleCommandSchema,
    success: [200, ResponseSpeciesFullSchema],
    write: true,
    handler: controllers.deleteSpeciesController.handle,
  });
  route(app, {
    method: "POST",
    url: `${item}/restore`,
    operationId: "restoreCampaignSpecies",
    permission: write(SPECIES_PERMISSIONS.restore),
    params,
    body: SpeciesLifecycleCommandSchema,
    success: [200, ResponseSpeciesFullSchema],
    write: true,
    handler: controllers.restoreSpeciesController.handle,
  });
  route(app, {
    method: "POST",
    url: `${item}/validate`,
    whileReadOnly: READS_ONLY,
    operationId: "validateCampaignSpecies",
    permission: write(SPECIES_PERMISSIONS.validate),
    params,
    success: [200, ResponseValidationSchema],
    handler: controllers.validateSpeciesController.handle,
  });
  route(app, {
    method: "GET",
    url: `${item}/usages`,
    operationId: "getCampaignSpeciesUsages",
    permission: campaignUsages,
    params,
    success: [200, ResponseAssetUsagesSchema],
    handler: controllers.getCampaignUsagesController.handle,
  });
  route(app, {
    method: "GET",
    url: `${item}/variants`,
    operationId: "listCampaignSpeciesVariants",
    permission: campaignRead,
    params,
    success: [200, ResponseSpeciesVariantListSchema],
    handler: controllers.listVariantsControllers.campaign.handle,
  });
  route(app, {
    method: "POST",
    url: `${item}/variants`,
    operationId: "createCampaignSpeciesVariant",
    permission: write(SPECIES_PERMISSIONS.create),
    params,
    body: CreateSpeciesVariantSchema,
    success: [201, ResponseSpeciesVariantFullSchema],
    write: true,
    handler: controllers.createVariantController.handle,
  });
  route(app, {
    method: "GET",
    url: variant,
    operationId: "getCampaignSpeciesVariant",
    permission: campaignRead,
    params: variantParams,
    success: [200, ResponseSpeciesVariantSchema],
    handler: controllers.getVariantControllers.campaign.handle,
  });
  route(app, {
    method: "PATCH",
    url: variant,
    operationId: "updateCampaignSpeciesVariant",
    permission: write(SPECIES_PERMISSIONS.update),
    params: variantParams,
    body: UpdateSpeciesVariantSchema,
    success: [200, ResponseUpdateSpeciesVariantSchema],
    write: true,
    handler: controllers.updateVariantController.handle,
  });
  route(app, {
    method: "DELETE",
    url: variant,
    operationId: "deleteCampaignSpeciesVariant",
    permission: write(SPECIES_PERMISSIONS.delete),
    params: variantParams,
    querystring: SpeciesLifecycleCommandSchema,
    success: [200, ResponseSpeciesVariantFullSchema],
    write: true,
    handler: controllers.deleteVariantController.handle,
  });
  // Deleting for good: only while nothing uses, links or refers to the variant.
  route(app, {
    method: "POST",
    url: `${variant}/purge`,
    operationId: "purgeCampaignSpeciesVariant",
    permission: write(SPECIES_PERMISSIONS.delete),
    params: variantParams,
    body: SpeciesLifecycleCommandSchema,
    success: [204, z.null()],
    write: true,
    handler: controllers.purgeVariantController.handle,
  });
  route(app, {
    method: "POST",
    url: `${variant}/restore`,
    operationId: "restoreCampaignSpeciesVariant",
    permission: write(SPECIES_PERMISSIONS.restore),
    params: variantParams,
    body: SpeciesLifecycleCommandSchema,
    success: [200, ResponseSpeciesVariantFullSchema],
    write: true,
    handler: controllers.restoreVariantController.handle,
  });
  route(app, {
    method: "POST",
    url: `${variant}/validate`,
    whileReadOnly: READS_ONLY,
    operationId: "validateCampaignSpeciesVariant",
    permission: write(SPECIES_PERMISSIONS.validate),
    params: variantParams,
    success: [200, ResponseValidationSchema],
    handler: controllers.validateVariantController.handle,
  });

  // ---------------------------------------------------------------------------
  // Catalog of a campaign
  // ---------------------------------------------------------------------------

  const catalog = "/campaigns/:campaignId/catalog/species";
  const catalogItem = `${catalog}/:speciesId`;

  route(app, {
    method: "GET",
    url: catalog,
    operationId: "listSpeciesCatalog",
    permission: campaignRead,
    params: RequestCampaignSpeciesListParamsSchema,
    querystring: RequestSpeciesCatalogQuerySchema,
    success: [200, ResponseSpeciesListSchema],
    handler: controllers.listSpeciesCatalogController.handle,
  });
  route(app, {
    method: "GET",
    url: catalogItem,
    operationId: "getCatalogSpecies",
    permission: campaignRead,
    params: RequestCampaignSpeciesParamsSchema,
    success: [200, ResponseSpeciesSchema],
    handler: controllers.getSpeciesControllers.catalog.handle,
  });
  route(app, {
    method: "GET",
    url: `${catalogItem}/variants`,
    operationId: "listCatalogSpeciesVariants",
    permission: campaignRead,
    params: RequestCampaignSpeciesParamsSchema,
    success: [200, ResponseSpeciesVariantListSchema],
    handler: controllers.listVariantsControllers.catalog.handle,
  });
  route(app, {
    method: "GET",
    url: `${catalogItem}/variants/:variantId`,
    operationId: "getCatalogSpeciesVariant",
    permission: campaignRead,
    params: RequestSpeciesVariantParamsSchema,
    success: [200, ResponseSpeciesVariantSchema],
    handler: controllers.getVariantControllers.catalog.handle,
  });
  route(app, {
    method: "GET",
    url: `${catalogItem}/features`,
    operationId: "getCatalogSpeciesFeatures",
    permission: campaignRead,
    params: RequestCampaignSpeciesParamsSchema,
    success: [200, ResponseSpeciesFeaturesSchema],
    handler: controllers.getFeaturesController.handle,
  });
  route(app, {
    method: "GET",
    url: `${catalogItem}/creation-options`,
    operationId: "getCatalogSpeciesCreationOptions",
    permission: campaignRead,
    params: RequestCampaignSpeciesParamsSchema,
    success: [200, ResponseSpeciesCreationOptionsSchema],
    handler: controllers.getCreationOptionsController.handle,
  });
  route(app, {
    method: "POST",
    url: `${catalogItem}/resolve`,
    whileReadOnly: READS_ONLY,
    operationId: "resolveCatalogSpeciesSelection",
    permission: campaignRead,
    params: RequestCampaignSpeciesParamsSchema,
    body: SpeciesSelectionSchema,
    success: [200, ResponseSpeciesSelectionSchema],
    write: true,
    handler: controllers.resolveSelectionController.handle,
  });
  route(app, {
    method: "GET",
    url: `${catalogItem}/usages`,
    operationId: "getCatalogSpeciesUsages",
    permission: campaignUsages,
    params: RequestCampaignSpeciesParamsSchema,
    success: [200, ResponseAssetUsagesSchema],
    handler: controllers.getCatalogUsagesController.handle,
  });
  route(app, {
    method: "POST",
    url: `${catalogItem}/fork`,
    operationId: "forkSpecies",
    permission: { key: SPECIES_PERMISSIONS.fork },
    params: RequestCampaignSpeciesParamsSchema,
    body: ForkSpeciesSchema,
    success: [201, ResponseSpeciesFullSchema],
    write: true,
    handler: controllers.forkSpeciesController.handle,
  });
}
