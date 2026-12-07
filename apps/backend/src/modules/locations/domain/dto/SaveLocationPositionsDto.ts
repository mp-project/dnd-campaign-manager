import { z } from "zod";

import { LocationPositionBaseSchema } from "#src/modules/locations/domain/dto/BaseLocationMapDto";

/** A whole map of pins moved at once ("Positionen speichern"). */
const SAVE_LOCATION_POSITIONS_MAX = 500;

/**
 * One place in the batch: `position` null takes it off the view. `expectedVersion` is the version of
 * its position as last read, null when it was never on the view; somebody else having moved it meanwhile is a
 * conflict (412) for the whole batch.
 */
const SaveLocationPositionSchema = z.strictObject({
  locationId: LocationPositionBaseSchema.shape.locationId,
  position: z.strictObject({ x: LocationPositionBaseSchema.shape.x.unwrap(), y: LocationPositionBaseSchema.shape.y.unwrap() }).nullable(),
  expectedVersion: z.number().int().positive().nullable(),
});

/** Several places of one view in one action, so the history undoes them together. */
export const SaveLocationPositionsSchema = z.strictObject({
  view: LocationPositionBaseSchema.shape.view,
  positions: z
    .array(SaveLocationPositionSchema)
    .min(1)
    .max(SAVE_LOCATION_POSITIONS_MAX)
    .refine((items) => new Set(items.map((item) => item.locationId)).size === items.length, {
      message: "One entry per place",
    }),
});

export type SaveLocationPositionsDto = z.infer<typeof SaveLocationPositionsSchema>;
