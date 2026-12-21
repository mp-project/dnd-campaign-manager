/** One casting a class or subclass gives at the character's level in it (`ClassSelectionService`). */
export type SlotCasting = {
  castingType: string;
  classLevel: number;
  unlockLevel: number | null;
  multiclassNumerator: number | null;
  multiclassDenominator: number | null;
  multiclassRounding: "UP" | "DOWN" | "NONE" | null;
  levels: readonly { level: number; spellSlots: readonly number[]; pactSlots: number | null; pactSlotLevel: number | null }[];
};

/** Slots per spell level and pact slots (their own pool, back after a short rest). */
export type SpellSlotLimits = {
  slots: { level: number; max: number }[];
  pact: { level: number; max: number } | null;
};

/** The ruleset's multiclass table: slots per caster level and spell level. */
type SlotProgression = readonly { casterLevel: number; slotLevel: number; slotCount: number }[];

const rowAt = (casting: SlotCasting) =>
  [...casting.levels].filter((row) => row.level <= casting.classLevel).sort((a, b) => b.level - a.level)[0];

const casts = (casting: SlotCasting) => casting.unlockLevel === null || casting.classLevel >= casting.unlockLevel;

/**
 * The spell slots of a character. One casting with slots takes its own table at its class level;
 * several add up their class levels by their multiclass share (rounded as each says) to a caster
 * level, which the ruleset's progression turns into slots. Pact magic stays apart.
 */
export function spellSlotsOf(castings: readonly SlotCasting[], progression: SlotProgression): SpellSlotLimits {
  const active = castings.filter(casts);
  const slotCastings = active.filter((casting) => casting.castingType !== "PACT");
  let counts: number[] = [];

  if (slotCastings.length === 1) {
    counts = [...(rowAt(slotCastings[0]!)?.spellSlots ?? [])];
  } else if (slotCastings.length > 1) {
    const share = slotCastings.reduce((sum, casting) => {
      if (casting.multiclassNumerator === null || casting.multiclassDenominator === null) return sum;
      const exact = (casting.classLevel * casting.multiclassNumerator) / casting.multiclassDenominator;
      return sum + (casting.multiclassRounding === "UP" ? Math.ceil(exact) : casting.multiclassRounding === "DOWN" ? Math.floor(exact) : exact);
    }, 0);
    const casterLevel = Math.min(20, Math.floor(share));

    for (const row of progression) {
      if (row.casterLevel === casterLevel) counts[row.slotLevel - 1] = row.slotCount;
    }
  }

  const slots = Array.from({ length: counts.length }, (_, index) => ({ level: index + 1, max: counts[index] ?? 0 })).filter(
    (slot) => slot.max > 0,
  );

  const pacts = active
    .filter((entry) => entry.castingType === "PACT")
    .map((casting) => rowAt(casting))
    .filter((row) => !!row?.pactSlots && !!row.pactSlotLevel)
    .map((row) => ({ level: row!.pactSlotLevel as number, max: row!.pactSlots as number }));
  const pact = pacts.length === 0 ? null : { level: Math.max(...pacts.map((entry) => entry.level)), max: pacts.reduce((sum, entry) => sum + entry.max, 0) };

  return { slots, pact };
}
