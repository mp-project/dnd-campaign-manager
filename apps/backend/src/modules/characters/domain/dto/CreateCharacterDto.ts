import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { CURRENCIES } from "#core/rules/vocabulary";
import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { COINS_MAX } from "#src/modules/characters/domain/CharacterState";
import { CharacterBaseSchema } from "#src/modules/characters/domain/dto/BaseCharacterDto";

const codeDto = z.string().min(1).max(60);

/**
 * What the new character takes of the starting equipment of its starting class and its background;
 * the items are created in its inventory, the coins go into its purse. Only when it is created.
 */
const StartingEquipmentSchema = z.strictObject({
  class: z
    .strictObject({
      optionCode: codeDto,
      /** Per group of alternatives, the index of the entry taken (entries of the option counted from 0). */
      alternatives: z.record(codeDto, z.number().int().min(0).max(100)).default({}),
      /** Per choice entry (its index), the items picked. */
      picks: z.record(z.string().regex(/^\d{1,3}$/), z.array(uuidDto).max(50)).default({}),
    })
    .nullable()
    .default(null),
  background: z
    .strictObject({
      optionCode: codeDto,
      /** Per choice entry (its key), the item picked. */
      itemChoices: z.record(codeDto, uuidDto).default({}),
    })
    .nullable()
    .default(null),
});

export type StartingEquipmentDto = z.infer<typeof StartingEquipmentSchema>;

/**
 * What a character already has that was played elsewhere (a filled paper sheet). Written with the
 * character, so it exists whole or not at all; a player needs the rights that running the inventory
 * and the live state take.
 */
const CarriedOverSchema = z.strictObject({
  items: z
    .array(
      z.strictObject({
        itemAssetId: uuidDto,
        quantity: z.number().int().min(1).max(1_000_000).default(1),
        /** Where the character has it at hand ("belt"). */
        quickAccess: z.string().trim().min(1).max(60).nullable().default(null),
        equipped: z.boolean().default(false),
        /** Taken over as far as the item and the number of attuned items allow it. */
        attuned: z.boolean().default(false),
      }),
    )
    .max(100)
    .default([]),
  coins: z.partialRecord(z.enum(CURRENCIES), z.number().int().min(0).max(COINS_MAX)).default({}),
  experience: CharacterBaseSchema.shape.experience.default(0),
  /** Current hit points, at most the maximum; null: all of them. */
  hitPoints: z.number().int().min(0).max(9_999).nullable().default(null),
  temporaryHitPoints: z.number().int().min(0).max(9_999).default(0),
  preparedSpells: z
    .array(z.strictObject({ classKey: z.string().min(1).max(60), spellAssetId: uuidDto }))
    .max(100)
    .default([]),
});

export type CarriedOverDto = z.infer<typeof CarriedOverSchema>;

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
    startingEquipment: StartingEquipmentSchema.nullable().default(null),
    carriedOver: CarriedOverSchema.nullable().default(null),
  });

export type CreateCharacterDto = z.infer<typeof CreateCharacterSchema>;
