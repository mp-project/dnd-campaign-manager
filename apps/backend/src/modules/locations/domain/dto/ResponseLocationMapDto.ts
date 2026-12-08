import { z } from "zod";

import {
  LocationMarkerBaseSchema,
  LocationPositionBaseSchema,
} from "#src/modules/locations/domain/dto/BaseLocationMapDto";
import type { LocationMarkerRow, LocationPositionRow } from "#src/modules/locations/domain/repository/LocationMapRepository";

const ResponseLocationPositionSchema = LocationPositionBaseSchema.pick({
  locationId: true,
  view: true,
  version: true,
}).extend({ x: LocationPositionBaseSchema.shape.x.unwrap(), y: LocationPositionBaseSchema.shape.y.unwrap() });

/**
 * The positions of the places the viewer reads that are on the view. `removed` names the places
 * taken off it with the version of their position, so saving them again needs no other request.
 */
export const ResponseLocationPositionListSchema = z.strictObject({
  data: z.array(ResponseLocationPositionSchema),
  removed: z.array(LocationPositionBaseSchema.pick({ locationId: true, version: true })),
});

/** Everything about a marker, for GMs, editors and administrators. */
const ResponseLocationMarkerFullSchema = LocationMarkerBaseSchema.extend({ view: z.literal("FULL") });

/**
 * What players see of a marker (only `WITH_LOCATION` ones of places they read): no note, and the
 * content only when they read it too.
 */
const ResponseLocationMarkerPlayerSchema = LocationMarkerBaseSchema.pick({
  id: true,
  locationId: true,
  number: true,
  label: true,
  targetAssetId: true,
  x: true,
  y: true,
  showLabel: true,
  version: true,
}).extend({ view: z.literal("PLAYER") });

export const ResponseLocationMarkerSchema = z.discriminatedUnion("view", [
  ResponseLocationMarkerFullSchema,
  ResponseLocationMarkerPlayerSchema,
]);

export const ResponseLocationMarkerListSchema = z.strictObject({
  data: z.array(ResponseLocationMarkerSchema),
});

export type ResponseLocationPositionListDto = z.infer<typeof ResponseLocationPositionListSchema>;
export type ResponseLocationMarkerDto = z.infer<typeof ResponseLocationMarkerSchema>;
export type ResponseLocationMarkerListDto = z.infer<typeof ResponseLocationMarkerListSchema>;

/** Positions on the view in `data`, the others in `removed`. */
export function toLocationPositionListResponse(rows: readonly LocationPositionRow[]): ResponseLocationPositionListDto {
  const answer: ResponseLocationPositionListDto = { data: [], removed: [] };

  for (const row of rows) {
    if (row.x === null || row.y === null) {
      answer.removed.push({ locationId: row.locationId, version: row.version });
    } else {
      answer.data.push({ locationId: row.locationId, view: row.view, x: row.x, y: row.y, version: row.version });
    }
  }

  return answer;
}

export function toLocationMarkerFullResponse(row: LocationMarkerRow): ResponseLocationMarkerDto {
  return {
    view: "FULL",
    id: row.id,
    locationId: row.locationId,
    number: row.number,
    label: row.label,
    targetAssetId: row.targetAssetId,
    gmNote: row.gmNote,
    x: row.x,
    y: row.y,
    showLabel: row.showLabel,
    visibility: row.visibility,
    version: row.version,
  };
}

/** `readableTarget` says whether the player reads the content the marker stands for. */
export function toLocationMarkerPlayerResponse(row: LocationMarkerRow, readableTarget: boolean): ResponseLocationMarkerDto {
  return {
    view: "PLAYER",
    id: row.id,
    locationId: row.locationId,
    number: row.number,
    label: row.label,
    targetAssetId: readableTarget ? row.targetAssetId : null,
    x: row.x,
    y: row.y,
    showLabel: row.showLabel,
    version: row.version,
  };
}
