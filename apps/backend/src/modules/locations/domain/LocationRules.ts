import type { LocationType } from "#src/modules/locations/domain/dto/BaseLocationDto";

/**
 * The level of each kind of place (at most 6). A place lies only in a place of a lower level; the
 * one exception is a site in a district (`fitsIn`). A district is a part of a city, village, cave or site.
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

/**
 * Whether a place of kind `child` may lie in a place of kind `parent`: of a lower level, or a site (a
 * well, a pier) in a district. Sites and districts may hold each other, so only they could run in a circle.
 */
export function fitsIn(child: LocationType, parent: LocationType): boolean {
  return LOCATION_TYPE_LEVELS[parent] < LOCATION_TYPE_LEVELS[child] || (child === "SITE" && parent === "DISTRICT");
}

/** Kinds that may hold each other: a place of them can end up inside itself. */
export function canCircle(type: LocationType): boolean {
  return type === "SITE" || type === "DISTRICT";
}
