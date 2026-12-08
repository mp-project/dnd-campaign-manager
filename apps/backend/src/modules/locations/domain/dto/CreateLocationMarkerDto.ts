import { z } from "zod";

import { LocationMarkerBaseSchema } from "#src/modules/locations/domain/dto/BaseLocationMapDto";

/** A new marker gets the next free number of its place. */
export const CreateLocationMarkerSchema = LocationMarkerBaseSchema.pick({
  label: true,
  x: true,
  y: true,
}).extend({
  targetAssetId: LocationMarkerBaseSchema.shape.targetAssetId.optional(),
  gmNote: LocationMarkerBaseSchema.shape.gmNote.optional(),
  showLabel: LocationMarkerBaseSchema.shape.showLabel.default(false),
  visibility: LocationMarkerBaseSchema.shape.visibility.default("GM_ONLY"),
});

export type CreateLocationMarkerDto = z.infer<typeof CreateLocationMarkerSchema>;
