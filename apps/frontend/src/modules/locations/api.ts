import { api, type ApiData, unwrap, originalApi } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type LocationListItem = ApiData<"listLocations">["data"][number];
export type Location = ApiData<"getLocation">;
export type FullLocation = Extract<Location, { view: "FULL" }>;
export type LocationConnection = FullLocation["connections"][number];
export type LocationType = LocationListItem["type"];
export type LocationAccessibility = LocationListItem["accessibility"];
export type LocationCondition = LocationListItem["condition"];
export type LocationWay = Location["ways"][number];

type ListQuery = NonNullable<operations["listLocations"]["parameters"]["query"]>;

/** The whole hierarchy the viewer reads in one answer (`archived`: the archived places instead). */
export function listLocations(campaignId: string, query: ListQuery = {}) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/locations", { params: { path: { campaignId }, query } }));
}

export function getLocation(campaignId: string, locationId: string, client = api) {
  return unwrap(
    client.GET("/api/v1/campaigns/{campaignId}/locations/{locationId}", { params: { path: { campaignId, locationId } } }),
  );
}

/** Archives a place; it can be restored. Places inside keep it from being archived (409). */
export function archiveLocation(campaignId: string, locationId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/locations/{locationId}", {
      params: { path: { campaignId, locationId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restoreLocation(campaignId: string, locationId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/locations/{locationId}/restore", {
      params: { path: { campaignId, locationId } },
      body: { expectedAssetVersion },
    }),
  );
}

type BodyOf<Operation extends keyof operations> = NonNullable<
  operations[Operation]["requestBody"]
>["content"]["application/json"];
export type CreateLocationBody = BodyOf<"createLocation">;
export type UpdateLocationBody = BodyOf<"updateLocation">;

/** The full view of a place for the editor (game master and editors). */
export async function getFullLocation(campaignId: string, locationId: string): Promise<FullLocation | null> {
  const place = await getLocation(campaignId, locationId, originalApi);
  return place.view === "FULL" ? place : null;
}

export function createLocation(campaignId: string, body: CreateLocationBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/locations", { params: { path: { campaignId } }, body }));
}

/** Sends both versions of the last answer: the place's and its asset's. */
export function updateLocation(campaignId: string, locationId: string, body: UpdateLocationBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/locations/{locationId}", { params: { path: { campaignId, locationId } }, body }),
  );
}

export type LocationMapView = operations["listLocationPositions"]["parameters"]["query"]["view"];
export type LocationPositions = ApiData<"listLocationPositions">;
export type SaveLocationPositionsBody = BodyOf<"saveLocationPositions">;

/** Where the places the viewer reads are drawn in one view; `removed` were taken off it. */
export function listLocationPositions(campaignId: string, view: LocationMapView) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/locations/positions", { params: { path: { campaignId }, query: { view } } }),
  );
}

/** Puts places on a view, moves them or takes them off it, all in one action (412 if one is stale). */
export function saveLocationPositions(campaignId: string, body: SaveLocationPositionsBody) {
  return unwrap(api.PUT("/api/v1/campaigns/{campaignId}/locations/positions", { params: { path: { campaignId } }, body }));
}

export type LocationMarker = ApiData<"listLocationMarkers">["data"][number];
export type FullLocationMarker = Extract<LocationMarker, { view: "FULL" }>;
export type CreateLocationMarkerBody = BodyOf<"createLocationMarker">;
export type UpdateLocationMarkerBody = BodyOf<"updateLocationMarker">;

/** The numbered markers on a place's map, in the viewer's view. */
export function listLocationMarkers(campaignId: string, locationId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/locations/{locationId}/markers", { params: { path: { campaignId, locationId } } }),
  );
}

/** A new marker gets the next number of its place (numbers are never handed out twice). */
export function createLocationMarker(campaignId: string, locationId: string, body: CreateLocationMarkerBody) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/locations/{locationId}/markers", { params: { path: { campaignId, locationId } }, body }),
  );
}

export function updateLocationMarker(campaignId: string, locationId: string, markerId: string, body: UpdateLocationMarkerBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/locations/{locationId}/markers/{markerId}", {
      params: { path: { campaignId, locationId, markerId } },
      body,
    }),
  );
}

export function deleteLocationMarker(campaignId: string, locationId: string, markerId: string, expectedVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/locations/{locationId}/markers/{markerId}", {
      params: { path: { campaignId, locationId, markerId }, query: { expectedVersion } },
    }),
  );
}
