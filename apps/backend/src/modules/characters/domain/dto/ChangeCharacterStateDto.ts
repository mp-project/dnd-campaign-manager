import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { CONDITIONS, CURRENCIES } from "#core/rules/vocabulary";
import { COINS_MAX, DEATH_SAVE_RESULTS, EXHAUSTION_MAX } from "#src/modules/characters/domain/CharacterState";

const amountDto = z.number().int().min(1).max(9_999);
const deltaDto = z.number().int().min(-100).max(100).refine((value) => value !== 0, { message: "A change can't be 0" });
// A die has at least one face (d0 can't be rolled).
const dieDto = z.string().regex(/^[dD][1-9]\d?$/);
const slotDto = z.enum(["1", "2", "3", "4", "5", "6", "7", "8", "9", "PACT"]);

/**
 * One change of a character's live state. Amounts are deltas (damage 7, one slot used), so changes
 * of several people at the table add up instead of overwriting each other.
 */
export const ChangeCharacterStateSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("DAMAGE"), amount: amountDto }),
  z.strictObject({ action: z.literal("HEAL"), amount: amountDto }),
  z.strictObject({ action: z.literal("SET_TEMP_HIT_POINTS"), amount: z.number().int().min(0).max(9_999) }),
  z.strictObject({ action: z.literal("SET_HIT_POINTS"), current: z.number().int().min(0).max(9_999) }),
  /**
   * Moves hit points and temporary hit points by the given amounts (an undo of damage or healing:
   * what that change did, taken back on the state as it is now). Death saves stay, unless the
   * character comes back above 0 like through healing; a dead character isn't brought back.
   */
  z.strictObject({ action: z.literal("ADJUST_HIT_POINTS"), current: z.number().int().min(-9_999).max(9_999), temp: z.number().int().min(-9_999).max(9_999) }),
  z.strictObject({ action: z.literal("DEATH_SAVE"), result: z.enum(DEATH_SAVE_RESULTS) }),
  z.strictObject({ action: z.literal("STABILIZE") }),
  z.strictObject({ action: z.literal("CONDITION"), condition: z.enum(CONDITIONS).exclude(["EXHAUSTION"]), active: z.boolean() }),
  z.strictObject({ action: z.literal("EXHAUSTION"), level: z.number().int().min(0).max(EXHAUSTION_MAX) }),
  z.strictObject({ action: z.literal("INSPIRATION"), active: z.boolean() }),
  z.strictObject({ action: z.literal("USE_RESOURCE"), resourceId: z.string().min(1).max(200), amount: deltaDto }),
  z.strictObject({ action: z.literal("USE_SPELL_SLOT"), slot: slotDto, amount: deltaDto }),
  z.strictObject({ action: z.literal("USE_HIT_DIE"), die: dieDto, amount: deltaDto }),
  z.strictObject({
    action: z.literal("SHORT_REST"),
    /** Hit dice spent; without `rolls` the server rolls them, else the player's results (one per die). */
    hitDice: z
      .array(
        z
          .strictObject({ die: dieDto, count: z.number().int().min(1).max(20), rolls: z.array(z.number().int().min(1).max(100)).max(20).optional() })
          .refine((entry) => !entry.rolls || entry.rolls.length === entry.count, { path: ["rolls"], message: "One roll per die" }),
      )
      .max(6)
      .default([]),
  }),
  z.strictObject({ action: z.literal("LONG_REST") }),
  z.strictObject({ action: z.literal("PREPARE_SPELL"), classKey: z.string().min(1).max(60), spellAssetId: uuidDto, prepared: z.boolean() }),
  /** `slot` null: a cantrip, or a ritual cast without a slot. */
  z.strictObject({ action: z.literal("CAST_SPELL"), spellAssetId: uuidDto, slot: slotDto.nullable() }),
  z.strictObject({ action: z.literal("END_CONCENTRATION") }),
  /** Coins in (positive) and out (negative) of the purse, per currency; nothing is changed into other coins. */
  z.strictObject({
    action: z.literal("COINS"),
    changes: z
      .partialRecord(z.enum(CURRENCIES), z.number().int().min(-COINS_MAX).max(COINS_MAX))
      .refine((changes) => Object.values(changes).some((value) => value !== 0), { message: "Change at least one currency" }),
  }),
]);

export type ChangeCharacterStateDto = z.infer<typeof ChangeCharacterStateSchema>;
