import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { CURRENCIES } from "#core/rules/vocabulary";
import { EMPTY_CHARACTER_STATE, stateViewOf, type StateLimits, type StateResult } from "#src/modules/characters/domain/CharacterState";
import type { CharacterStateRow } from "#src/modules/characters/domain/repository/CharacterStateRepository";

const usedSchema = z.strictObject({ level: z.number().int(), max: z.number().int(), spent: z.number().int() });

/** The live state of a character against the maxima of its sheet. */
export const ResponseCharacterStateSchema = z.strictObject({
  /** Counts the changes (0 before the first one); newer data is the higher number. */
  version: z.number().int(),
  updatedAt: z.string().datetime().nullable(),
  hitPoints: z.strictObject({ current: z.number().int(), max: z.number().int(), temp: z.number().int() }),
  hitDice: z.array(z.strictObject({ die: z.string(), total: z.number().int(), spent: z.number().int() })),
  deathSaves: z.strictObject({
    successes: z.number().int(),
    failures: z.number().int(),
    stable: z.boolean(),
    /** At 0 hit points, neither stable nor dead: death saving throws are due. */
    dying: z.boolean(),
    dead: z.boolean(),
  }),
  conditions: z.array(z.string()),
  exhaustion: z.number().int(),
  inspiration: z.boolean(),
  /** Resources the character's features declare (`<feature asset id>:<key>`), with what is used. */
  resources: z.array(
    z.strictObject({
      id: z.string(),
      featureAssetId: uuidDto,
      key: z.string(),
      name: z.string(),
      max: z.number().int(),
      spent: z.number().int(),
      recovery: z.string(),
    }),
  ),
  spellSlots: z.array(usedSchema),
  pactSlots: usedSchema.nullable(),
  /** Prepared spells of the classes that prepare (known and granted spells are always ready). */
  preparedSpells: z.array(z.strictObject({ classKey: z.string(), spellAssetId: uuidDto })),
  /** The spell concentrated on, with the slot level it was cast at (0: cantrip or ritual). */
  concentration: z.strictObject({ spellAssetId: uuidDto, level: z.number().int() }).nullable(),
  /** Coins in the purse per currency (0 where there are none). */
  coins: z.strictObject(Object.fromEntries(CURRENCIES.map((currency) => [currency, z.number().int()])) as Record<(typeof CURRENCIES)[number], z.ZodNumber>),
});

export type ResponseCharacterStateDto = z.infer<typeof ResponseCharacterStateSchema>;

/** The answer of a change: the new state, and what a short rest healed with its rolls. */
export const ResponseCharacterStateChangeSchema = z.strictObject({
  characterId: uuidDto,
  state: ResponseCharacterStateSchema,
  result: z
    .strictObject({
      healed: z.number().int(),
      rolls: z.array(z.strictObject({ die: z.string(), roll: z.number().int(), total: z.number().int() })),
    })
    .nullable(),
  /**
   * What the change did to hit points and temporary hit points (after − before, under the row's
   * lock), so an undo takes back exactly that with `ADJUST_HIT_POINTS`.
   */
  hitPointChange: z.strictObject({ current: z.number().int(), temp: z.number().int() }),
});

export type ResponseCharacterStateChangeDto = z.infer<typeof ResponseCharacterStateChangeSchema>;

/** The characters a group rest reached. */
export const ResponseGroupRestSchema = z.strictObject({
  characterIds: z.array(uuidDto),
  /** Characters left out: dead ones don't rest. */
  skippedIds: z.array(uuidDto),
});

export type ResponseGroupRestDto = z.infer<typeof ResponseGroupRestSchema>;

export function toCharacterStateResponse(row: CharacterStateRow | null | undefined, limits: StateLimits): ResponseCharacterStateDto {
  return {
    version: row?.version ?? 0,
    updatedAt: row?.updatedAt.toISOString() ?? null,
    ...stateViewOf(row?.state ?? EMPTY_CHARACTER_STATE, limits),
  };
}

export function toCharacterStateChangeResponse(
  characterId: string,
  row: CharacterStateRow,
  limits: StateLimits,
  result: StateResult,
  hitPointChange: { current: number; temp: number },
): ResponseCharacterStateChangeDto {
  return { characterId, state: toCharacterStateResponse(row, limits), result, hitPointChange };
}

