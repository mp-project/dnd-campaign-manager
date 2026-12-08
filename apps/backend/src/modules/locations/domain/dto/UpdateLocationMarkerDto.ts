import { z } from "zod";

import { expectedVersionDto } from "#core/http/dto";
import { LocationMarkerBaseSchema } from "#src/modules/locations/domain/dto/BaseLocationMapDto";

/** Only a change of the same field by somebody else is a conflict (412); moving it changes `x`/`y`. */
export const UpdateLocationMarkerSchema = LocationMarkerBaseSchema.pick({
  label: true,
  targetAssetId: true,
  gmNote: true,
  x: true,
  y: true,
  showLabel: true,
  visibility: true,
})
  .partial()
  .extend(expectedVersionDto.shape)
  .refine(
    (value) => Object.entries(value).some(([key, fieldValue]) => key !== "expectedVersion" && fieldValue !== undefined),
    { message: "At least one field must be provided for patch updates" },
  );

export type UpdateLocationMarkerDto = z.infer<typeof UpdateLocationMarkerSchema>;
