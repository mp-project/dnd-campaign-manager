import { describe, expect, it } from "vitest";

import { cryptoDie, parseDice, rollAbilityScores, rollDice } from "@/modules/guides/tools/dice";

const sequence = (...values: number[]) => {
  let index = 0;
  return () => values[index++ % values.length] as number;
};

describe("dice expressions", () => {
  it("reads W and d notation with numbers and signs", () => {
    expect(parseDice("2W6+3")).toEqual([
      { sign: 1, count: 2, sides: 6, value: 0 },
      { sign: 1, count: 0, sides: null, value: 3 },
    ]);
    expect(parseDice(" d20 - 1 ")).toEqual([
      { sign: 1, count: 1, sides: 20, value: 0 },
      { sign: -1, count: 0, sides: null, value: 1 },
    ]);
    expect(parseDice("8d6")).toHaveLength(1);
  });

  it("refuses what is no expression or too many dice", () => {
    for (const input of ["", "w", "2x6", "2W6++3", "1d1", "101d6", "1d1001", "abc"]) expect(parseDice(input)).toBeNull();
  });

  it("adds dice and numbers", () => {
    const roll = rollDice("2W6+3", parseDice("2W6+3")!, sequence(4, 5));
    expect(roll.total).toBe(12);
    expect(roll.terms[0]?.rolls).toEqual([4, 5]);
  });

  it("keeps the higher or lower of two d20 with advantage or disadvantage", () => {
    expect(rollDice("1d20+5", parseDice("1d20+5")!, sequence(3, 17), "advantage").total).toBe(22);
    expect(rollDice("1d20+5", parseDice("1d20+5")!, sequence(3, 17), "disadvantage").total).toBe(8);
    expect(rollDice("2d20", parseDice("2d20")!, sequence(3, 17), "advantage").kept).toBeNull();
  });

  it("drops the lowest of 4d6 for each ability score", () => {
    const scores = rollAbilityScores(sequence(1, 6, 5, 4));
    expect(scores).toHaveLength(6);
    expect(scores[0]).toEqual({ rolls: [1, 6, 5, 4], score: 15 });
  });

  it("rolls fair dice within their faces", () => {
    const seen = new Set<number>();
    for (let index = 0; index < 600; index += 1) seen.add(cryptoDie(6));
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
