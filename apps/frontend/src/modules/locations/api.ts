import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type LocationListItem = ApiData<"listLocations">["data"][number];
type Location = ApiData<"getLocation">;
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

export function getLocation(campaignId: string, locationId: string) {
  return unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/locations/{locationId}", { params: { path: { campaignId, locationId } } }),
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
  const place = await getLocation(campaignId, locationId);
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
