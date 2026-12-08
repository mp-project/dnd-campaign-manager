import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import {
  LOCATION_MAP_VIEWS,
  LOCATION_MARKER_LABEL_MAX_LENGTH,
  LOCATION_MARKER_NOTE_MAX_LENGTH,
  LOCATION_MARKER_VISIBILITIES,
} from "#src/modules/locations/domain/entities/LocationMapTables";

/** A share of the picture's width or height: 0 at the left/top edge, 1 at the right/bottom one. */
const fractionDto = z.number().min(0).max(1);

/**
 * The position of a place in one view: in `ATLAS` on the map of the place it lies in, in `BOARD`
 * on the board of the places beside it. Request and response DTOs derive from it via `pick`.
 */
export const LocationPositionBaseSchema = z.strictObject({
  id: uuidDto,
  locationId: uuidDto,
  view: z.enum(LOCATION_MAP_VIEWS),
  /** Null (both) while the place is off the view. */
  x: fractionDto.nullable(),
  y: fractionDto.nullable(),
  version: z.number().int().positive(),
});

/** A numbered marker on the picture of a place. */
export const LocationMarkerBaseSchema = z.strictObject({
  id: uuidDto,
  locationId: uuidDto,
  number: z.number().int().positive(),
  label: z.string().trim().min(1).max(LOCATION_MARKER_LABEL_MAX_LENGTH),
  /** The content it stands for (an asset of the campaign); null for a label only. */
  targetAssetId: uuidDto.nullable(),
  /** Raw text for GMs and editors, never rendered as HTML. */
  gmNote: z.string().trim().min(1).max(LOCATION_MARKER_NOTE_MAX_LENGTH).nullable(),
  x: fractionDto,
  y: fractionDto,
  /** Whether the label is written beside the marker, not only in the legend. */
  showLabel: z.boolean(),
  visibility: z.enum(LOCATION_MARKER_VISIBILITIES),
  version: z.number().int().positive(),
});

export type LocationMapView = z.infer<typeof LocationPositionBaseSchema>["view"];
