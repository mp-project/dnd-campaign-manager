import { z } from "zod";

import { StatBlockSchema } from "#src/modules/actors/index";
import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { NpcBaseSchema } from "#src/modules/npcs/domain/dto/BaseNpcDto";

/** A species is a species asset or free text, not both. */
export function speciesFits(value: { speciesAssetId?: string | null | undefined; speciesText?: string | null | undefined }): boolean {
  return value.speciesAssetId == null || value.speciesText == null;
}

export const SPECIES_ISSUE = { message: "Either a species or a species text", path: ["speciesText"] };

/** Asset, person and (if given) its stat block are created in one action; relationships, links and pictures follow through their routes. */
export const CreateNpcSchema = NpcBaseSchema.pick({ name: true })
  .extend({
    summary: NpcBaseSchema.shape.summary.optional(),
    status: AssetEditableStatusSchema.default("ACTIVE"),
    role: NpcBaseSchema.shape.role.default("NEUTRAL"),
    roleLabel: NpcBaseSchema.shape.roleLabel.optional(),
    attitude: NpcBaseSchema.shape.attitude.default("NEUTRAL"),
    lifeStatus: NpcBaseSchema.shape.lifeStatus.default("ALIVE"),
    speciesAssetId: NpcBaseSchema.shape.speciesAssetId.optional(),
    speciesText: NpcBaseSchema.shape.speciesText.optional(),
    locationAssetId: NpcBaseSchema.shape.locationAssetId.optional(),
    epithet: NpcBaseSchema.shape.epithet.optional(),
    appearance: NpcBaseSchema.shape.appearance.optional(),
    voice: NpcBaseSchema.shape.voice.optional(),
    description: NpcBaseSchema.shape.description.default(""),
    gmNotes: NpcBaseSchema.shape.gmNotes.optional(),
    secret: NpcBaseSchema.shape.secret.optional(),
    level: NpcBaseSchema.shape.level.optional(),
    /** The person's stat block; left out for a person without one. */
    statBlock: StatBlockSchema.optional(),
  })
  .refine(speciesFits, SPECIES_ISSUE);

export type CreateNpcDto = z.infer<typeof CreateNpcSchema>;
