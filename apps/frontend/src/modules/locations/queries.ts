import { queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { campaignKey } from "@/core/api/queryClient";

import { getFullLocation, getLocation, type LocationMapView, listLocationMarkers, listLocationPositions, listLocations } from "./api";

/** Every place the viewer reads (one answer, the tree is built here); `archived` the archived ones. */
export function locationsQuery(campaignId: string, archived = false) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "locations", "list", { archived }),
    queryFn: async () => (await listLocations(campaignId, archived ? { archived: true } : {})).data,
    ...cachePolicy("content"),
  });
}

/** One place with its path and ways, in the view the viewer gets. */
export function locationQuery(campaignId: string, locationId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "locations", "detail", locationId),
    queryFn: () => getLocation(campaignId, locationId),
    ...cachePolicy("content"),
  });
}

/** One place in the full view, for its editor. */
export function editableLocationQuery(campaignId: string, locationId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "locations", "editable", locationId),
    queryFn: () => getFullLocation(campaignId, locationId),
    ...cachePolicy("private"),
  });
}

/** The positions of one view (atlas or board) of the places the viewer reads. */
export function locationPositionsQuery(campaignId: string, view: LocationMapView) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "locations", "positions", view),
    queryFn: () => listLocationPositions(campaignId, view),
    ...cachePolicy("content"),
  });
}

/** The markers on one place's map, in the viewer's view. */
export function locationMarkersQuery(campaignId: string, locationId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "locations", "markers", locationId),
    queryFn: async () => (await listLocationMarkers(campaignId, locationId)).data,
    ...cachePolicy("content"),
  });
}
