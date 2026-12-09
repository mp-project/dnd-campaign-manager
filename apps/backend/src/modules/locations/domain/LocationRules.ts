import type { LocationType } from "#src/modules/locations/domain/dto/BaseLocationDto";

/**
 * The level of each kind of place (at most 6). A place lies only in a place of a lower level, so the hierarchy
 * is at most six deep and can't run in a circle. A district is a part of a city, village, cave or site.
 */
export const LOCATION_TYPE_LEVELS: Readonly<Record<LocationType, number>> = {
  WORLD: 1,
  REGION: 2,
  CITY: 3,
  VILLAGE: 3,
  CAVE: 3,
  SITE: 3,
  DISTRICT: 4,
  BUILDING: 5,
  ROOM: 6,
  SUBAREA: 6,
};

/** Whether a place of kind `child` may lie in a place of kind `parent`. */
export function fitsIn(child: LocationType, parent: LocationType): boolean {
  return LOCATION_TYPE_LEVELS[parent] < LOCATION_TYPE_LEVELS[child];
}
