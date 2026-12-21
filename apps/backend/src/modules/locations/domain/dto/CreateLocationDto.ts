import { z } from "zod";

import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { LocationBaseSchema } from "#src/modules/locations/domain/dto/BaseLocationDto";

/** An open place has no condition of entry. */
function accessFits(value: { accessibility?: string | undefined; accessCondition?: string | null | undefined }): boolean {
  return value.accessibility !== "OPEN" || value.accessCondition == null;
}

/** Asset and location are created in one action; links and pictures follow through their routes. */
export const CreateLocationSchema = LocationBaseSchema.pick({
  name: true,
  type: true,
})
  .extend({
    summary: LocationBaseSchema.shape.summary.optional(),
    status: AssetEditableStatusSchema.default("ACTIVE"),
    parentId: LocationBaseSchema.shape.parentId.optional(),
    accessibility: LocationBaseSchema.shape.accessibility.default("OPEN"),
    accessCondition: LocationBaseSchema.shape.accessCondition.optional(),
    epithet: LocationBaseSchema.shape.epithet.optional(),
    condition: LocationBaseSchema.shape.condition.default("INTACT"),
    description: LocationBaseSchema.shape.description.default(""),
    gmNotes: LocationBaseSchema.shape.gmNotes.optional(),
    secret: LocationBaseSchema.shape.secret.optional(),
    connections: LocationBaseSchema.shape.connections.default([]),
    ambienceAssetIds: LocationBaseSchema.shape.ambienceAssetIds.default([]),
  })
  .refine(accessFits, { message: "An open place has no condition of entry", path: ["accessCondition"] });

export type CreateLocationDto = z.infer<typeof CreateLocationSchema>;
