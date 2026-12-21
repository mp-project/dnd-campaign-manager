/** A die roll's random source: a whole number from 1 to `sides`. */
export type DieRoller = (sides: number) => number;

/** Fair dice from the browser's cryptographic generator (rejection sampling, no modulo bias). */
export const cryptoDie: DieRoller = (sides) => {
  const limit = Math.floor(0x1_0000_0000 / sides) * sides;
  const buffer = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buffer);
    const value = buffer[0] as number;
    if (value < limit) return (value % sides) + 1;
  }
};

export const DIE_SIDES = [4, 6, 8, 10, 12, 20, 100] as const;

const MAX_DICE = 100;
const MAX_SIDES = 1_000;

/** One part of an expression: dice (`2W6`, `d20`) or a number, with its sign. */
type Term = { sign: 1 | -1; count: number; sides: number | null; value: number };

type RolledTerm = { sign: 1 | -1; sides: number | null; rolls: number[]; value: number };

export type DiceRoll = { expression: string; terms: RolledTerm[]; total: number; kept: number | null };

/**
 * Reads `2W6+3`, `1d20 - 1`, `d8+d6`: dice as `<count>W<sides>` or `<count>d<sides>` (count
 * optional), whole numbers, joined by `+` or `-`. Null for anything else or more than 100 dice.
 */
export function parseDice(input: string): Term[] | null {
  const text = input.replace(/\s+/g, "").toLowerCase();
  if (!text || !/^[+-]?(\d*[dw]\d+|\d+)([+-](\d*[dw]\d+|\d+))*$/.test(text)) return null;
  const terms: Term[] = [];
  for (const match of text.matchAll(/([+-]?)(\d*)([dw])?(\d+)/g)) {
    const sign = match[1] === "-" ? -1 : 1;
    if (match[3]) {
      const count = match[2] ? Number(match[2]) : 1;
      const sides = Number(match[4]);
      if (count < 1 || sides < 2 || sides > MAX_SIDES) return null;
      terms.push({ sign, count, sides, value: 0 });
    } else {
      terms.push({ sign, count: 0, sides: null, value: Number(match[4]) });
    }
  }
  return terms.reduce((sum, term) => sum + term.count, 0) > MAX_DICE ? null : terms;
}

/** Rolls a read expression; `advantage` rolls a lone d20 twice and keeps the higher (or lower). */
export function rollDice(
  expression: string,
  terms: readonly Term[],
  die: DieRoller = cryptoDie,
  advantage: "advantage" | "disadvantage" | null = null,
): DiceRoll {
  const d20s = terms.filter((term) => term.sides === 20);
  const twice = advantage !== null && d20s.length === 1 && d20s[0]?.count === 1;
  let kept: number | null = null;
  const rolled = terms.map((term): RolledTerm => {
    if (term.sides === null) return { sign: term.sign, sides: null, rolls: [], value: term.sign * term.value };
    const rolls = Array.from({ length: twice && term.sides === 20 ? 2 : term.count }, () => die(term.sides as number));
    const sum = twice && term.sides === 20 ? (kept = advantage === "advantage" ? Math.max(...rolls) : Math.min(...rolls)) : rolls.reduce((a, b) => a + b, 0);
    return { sign: term.sign, sides: term.sides, rolls, value: term.sign * sum };
  });
  return { expression, terms: rolled, total: rolled.reduce((sum, term) => sum + term.value, 0), kept };
}

/** Six ability scores, each 4d6 without the lowest die. */
export function rollAbilityScores(die: DieRoller = cryptoDie): { rolls: number[]; score: number }[] {
  return Array.from({ length: 6 }, () => {
    const rolls = Array.from({ length: 4 }, () => die(6));
    const lowest = Math.min(...rolls);
    return { rolls, score: rolls.reduce((a, b) => a + b, 0) - lowest };
  });
}
