import type { FastifyInstance } from "fastify";

import { errorResponseDto } from "#core/http/dto";
import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { ResponseAssetUsagesSchema } from "#src/modules/asset-links/index";
import { CreateLocationSchema } from "#src/modules/locations/domain/dto/CreateLocationDto";
import {
  RequestLocationItemParamsSchema,
  RequestLocationsParamsSchema,
  RequestLocationsQuerySchema,
} from "#src/modules/locations/domain/dto/RequestLocationDto";
import {
  ResponseLocationFullSchema,
  ResponseLocationListSchema,
  ResponseLocationSchema,
  ResponseUpdateLocationSchema,
} from "#src/modules/locations/domain/dto/ResponseLocationDto";
import {
  LocationLifecycleCommandSchema,
  UpdateLocationSchema,
} from "#src/modules/locations/domain/dto/UpdateLocationDto";
import type { CreateLocationController } from "#src/modules/locations/http/controller/CreateLocationController";
import type { DeleteLocationController } from "#src/modules/locations/http/controller/DeleteLocationController";
import type { GetLocationController } from "#src/modules/locations/http/controller/GetLocationController";
import type { GetLocationUsagesController } from "#src/modules/locations/http/controller/GetLocationUsagesController";
import type { ListLocationsController } from "#src/modules/locations/http/controller/ListLocationsController";
import type { RestoreLocationController } from "#src/modules/locations/http/controller/RestoreLocationController";
import type { UpdateLocationController } from "#src/modules/locations/http/controller/UpdateLocationController";
import { LOCATIONS_PERMISSIONS } from "#src/modules/locations/permissions/LocationsPermissions";

type LocationsRouteControllers = {
  listLocationsController: ListLocationsController;
  createLocationController: CreateLocationController;
  getLocationController: GetLocationController;
  updateLocationController: UpdateLocationController;
  deleteLocationController: DeleteLocationController;
  restoreLocationController: RestoreLocationController;
  getLocationUsagesController: GetLocationUsagesController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Locations"];

const readErrorResponses = errorResponses(401, 403, 404);

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

export function registerLocationsRoutes(app: FastifyInstance, controllers: LocationsRouteControllers): void {
  app.get(
    "/campaigns/:campaignId/locations",
    {
      config: {
        permission: { key: LOCATIONS_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "listLocations",
        security,
        params: RequestLocationsParamsSchema,
        querystring: RequestLocationsQuerySchema,
        response: {
          200: ResponseLocationListSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listLocationsController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/locations",
    {
      config: {
        permission: { key: LOCATIONS_PERMISSIONS.create },
      },
      schema: {
        tags,
        operationId: "createLocation",
        security,
        params: RequestLocationsParamsSchema,
        body: CreateLocationSchema,
        response: {
          201: ResponseLocationFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createLocationController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/locations/:locationId",
    {
      config: {
        permission: { key: LOCATIONS_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "getLocation",
        security,
        params: RequestLocationItemParamsSchema,
        response: {
          200: ResponseLocationSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getLocationController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/locations/:locationId",
    {
      config: {
        permission: { key: LOCATIONS_PERMISSIONS.update },
      },
      schema: {
        tags,
        operationId: "updateLocation",
        security,
        params: RequestLocationItemParamsSchema,
        body: UpdateLocationSchema,
        response: {
          200: ResponseUpdateLocationSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateLocationController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/locations/:locationId",
    {
      config: {
        permission: { key: LOCATIONS_PERMISSIONS.delete },
      },
      schema: {
        tags,
        operationId: "deleteLocation",
        security,
        params: RequestLocationItemParamsSchema,
        querystring: LocationLifecycleCommandSchema,
        response: {
          200: ResponseLocationFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteLocationController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/locations/:locationId/restore",
    {
      config: {
        permission: { key: LOCATIONS_PERMISSIONS.restore },
      },
      schema: {
        tags,
        operationId: "restoreLocation",
        security,
        params: RequestLocationItemParamsSchema,
        body: LocationLifecycleCommandSchema,
        response: {
          200: ResponseLocationFullSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.restoreLocationController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/locations/:locationId/usages",
    {
      config: {
        permission: { key: LOCATIONS_PERMISSIONS.readUsages, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "getLocationUsages",
        security,
        params: RequestLocationItemParamsSchema,
        response: {
          200: ResponseAssetUsagesSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.getLocationUsagesController.handle(request)),
  );
}
