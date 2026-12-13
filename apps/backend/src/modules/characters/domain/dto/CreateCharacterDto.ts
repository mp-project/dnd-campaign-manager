import type { z } from "zod";

import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { CharacterBaseSchema } from "#src/modules/characters/domain/dto/BaseCharacterDto";

/**
 * Asset and character are created in one action; pictures and links follow through their routes.
 * `playerId` is set only by GMs and editors (a player's character is always the player's own).
 */
export const CreateCharacterSchema = CharacterBaseSchema.pick({ name: true, abilities: true })
  .extend({
    summary: CharacterBaseSchema.shape.summary.optional(),
    status: AssetEditableStatusSchema.default("ACTIVE"),
    playerId: CharacterBaseSchema.shape.playerId.optional(),
    abilityMethod: CharacterBaseSchema.shape.abilityMethod.default("FREE"),
    species: CharacterBaseSchema.shape.species.default(null),
    background: CharacterBaseSchema.shape.background.default(null),
    classes: CharacterBaseSchema.shape.classes.default([]),
    feats: CharacterBaseSchema.shape.feats.default([]),
    overrides: CharacterBaseSchema.shape.overrides.default({}),
    alignment: CharacterBaseSchema.shape.alignment.optional(),
    age: CharacterBaseSchema.shape.age.optional(),
    height: CharacterBaseSchema.shape.height.optional(),
    weight: CharacterBaseSchema.shape.weight.optional(),
    appearance: CharacterBaseSchema.shape.appearance.optional(),
    personality: CharacterBaseSchema.shape.personality.optional(),
    ideals: CharacterBaseSchema.shape.ideals.optional(),
    bonds: CharacterBaseSchema.shape.bonds.optional(),
    flaws: CharacterBaseSchema.shape.flaws.optional(),
    backstory: CharacterBaseSchema.shape.backstory.optional(),
    gmNotes: CharacterBaseSchema.shape.gmNotes.optional(),
  });

export type CreateCharacterDto = z.infer<typeof CreateCharacterSchema>;
