import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { errorResponseDto } from "#core/http/dto";
import { errorResponses } from "#core/http/errorResponses";
import { sendHttpResponse } from "#core/http/httpResponse";
import { CreateLocationMarkerSchema } from "#src/modules/locations/domain/dto/CreateLocationMarkerDto";
import {
  DeleteLocationMarkerSchema,
  RequestLocationMarkerParamsSchema,
  RequestLocationPositionsQuerySchema,
} from "#src/modules/locations/domain/dto/RequestLocationMapDto";
import {
  RequestLocationItemParamsSchema,
  RequestLocationsParamsSchema,
} from "#src/modules/locations/domain/dto/RequestLocationDto";
import {
  ResponseLocationMarkerListSchema,
  ResponseLocationMarkerSchema,
  ResponseLocationPositionListSchema,
} from "#src/modules/locations/domain/dto/ResponseLocationMapDto";
import { SaveLocationPositionsSchema } from "#src/modules/locations/domain/dto/SaveLocationPositionsDto";
import { UpdateLocationMarkerSchema } from "#src/modules/locations/domain/dto/UpdateLocationMarkerDto";
import type { CreateLocationMarkerController } from "#src/modules/locations/http/controller/CreateLocationMarkerController";
import type { DeleteLocationMarkerController } from "#src/modules/locations/http/controller/DeleteLocationMarkerController";
import type { ListLocationMarkersController } from "#src/modules/locations/http/controller/ListLocationMarkersController";
import type { ListLocationPositionsController } from "#src/modules/locations/http/controller/ListLocationPositionsController";
import type { SaveLocationPositionsController } from "#src/modules/locations/http/controller/SaveLocationPositionsController";
import type { UpdateLocationMarkerController } from "#src/modules/locations/http/controller/UpdateLocationMarkerController";
import { LOCATIONS_PERMISSIONS } from "#src/modules/locations/permissions/LocationsPermissions";

type LocationMapRouteControllers = {
  listLocationPositionsController: ListLocationPositionsController;
  saveLocationPositionsController: SaveLocationPositionsController;
  listLocationMarkersController: ListLocationMarkersController;
  createLocationMarkerController: CreateLocationMarkerController;
  updateLocationMarkerController: UpdateLocationMarkerController;
  deleteLocationMarkerController: DeleteLocationMarkerController;
};

const security = [{ bearerAuth: [] }] as const;
const tags = ["Locations"];

const readErrorResponses = errorResponses(401, 403, 404);

const writeErrorResponses = errorResponses(400, 401, 403, 404, 409, 412);

/** Where places are drawn (atlas, board) and the markers on their pictures. */
export function registerLocationMapRoutes(app: FastifyInstance, controllers: LocationMapRouteControllers): void {
  app.get(
    "/campaigns/:campaignId/locations/positions",
    {
      config: {
        permission: { key: LOCATIONS_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "listLocationPositions",
        description:
          "The positions of one view (`ATLAS`: on the map of the place it lies in; `BOARD`: on the board of the places beside it) of every place the viewer reads.",
        security,
        params: RequestLocationsParamsSchema,
        querystring: RequestLocationPositionsQuerySchema,
        response: {
          200: ResponseLocationPositionListSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) =>
      sendHttpResponse(reply, await controllers.listLocationPositionsController.handle(request)),
  );

  app.put(
    "/campaigns/:campaignId/locations/positions",
    {
      config: {
        permission: { key: LOCATIONS_PERMISSIONS.update },
      },
      schema: {
        tags,
        operationId: "saveLocationPositions",
        description:
          "Puts places on a view, moves them or takes them off it (`position: null`) in one action. A position somebody else changed since `expectedVersion` is a 412 for the whole batch.",
        security,
        params: RequestLocationsParamsSchema,
        body: SaveLocationPositionsSchema,
        response: {
          200: ResponseLocationPositionListSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) =>
      sendHttpResponse(reply, await controllers.saveLocationPositionsController.handle(request)),
  );

  app.get(
    "/campaigns/:campaignId/locations/:locationId/markers",
    {
      config: {
        permission: { key: LOCATIONS_PERMISSIONS.read, hideAsNotFoundForPlayers: true },
      },
      schema: {
        tags,
        operationId: "listLocationMarkers",
        description:
          "The numbered markers on a place's picture. Players get those shown with the place, and a marker's content only when they read it.",
        security,
        params: RequestLocationItemParamsSchema,
        response: {
          200: ResponseLocationMarkerListSchema,
          400: errorResponseDto,
          ...readErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.listLocationMarkersController.handle(request)),
  );

  app.post(
    "/campaigns/:campaignId/locations/:locationId/markers",
    {
      config: {
        permission: { key: LOCATIONS_PERMISSIONS.update },
      },
      schema: {
        tags,
        operationId: "createLocationMarker",
        security,
        params: RequestLocationItemParamsSchema,
        body: CreateLocationMarkerSchema,
        response: {
          201: ResponseLocationMarkerSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.createLocationMarkerController.handle(request)),
  );

  app.patch(
    "/campaigns/:campaignId/locations/:locationId/markers/:markerId",
    {
      config: {
        permission: { key: LOCATIONS_PERMISSIONS.update },
      },
      schema: {
        tags,
        operationId: "updateLocationMarker",
        security,
        params: RequestLocationMarkerParamsSchema,
        body: UpdateLocationMarkerSchema,
        response: {
          200: ResponseLocationMarkerSchema,
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.updateLocationMarkerController.handle(request)),
  );

  app.delete(
    "/campaigns/:campaignId/locations/:locationId/markers/:markerId",
    {
      config: {
        permission: { key: LOCATIONS_PERMISSIONS.update },
      },
      schema: {
        tags,
        operationId: "deleteLocationMarker",
        security,
        params: RequestLocationMarkerParamsSchema,
        querystring: DeleteLocationMarkerSchema,
        response: {
          204: z.null(),
          ...writeErrorResponses,
        },
      },
    },
    async (request, reply) => sendHttpResponse(reply, await controllers.deleteLocationMarkerController.handle(request)),
  );
}
