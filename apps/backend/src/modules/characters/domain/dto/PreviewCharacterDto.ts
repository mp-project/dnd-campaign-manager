import type { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { CreateCharacterSchema } from "#src/modules/characters/domain/dto/CreateCharacterDto";

/**
 * A build to compute without storing it (the wizard, a change of species or class on the sheet);
 * `characterId` names the stored character it changes, so what it already has counts as kept.
 */
export const PreviewCharacterSchema = CreateCharacterSchema.pick({
  abilities: true,
  species: true,
  background: true,
  classes: true,
  feats: true,
  overrides: true,
}).extend({ characterId: uuidDto.optional() });

export type PreviewCharacterDto = z.infer<typeof PreviewCharacterSchema>;
