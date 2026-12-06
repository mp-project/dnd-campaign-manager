import { describe, expect, it } from "vitest";

import { checkFormula, parseFormula, printFormula } from "@/modules/features/formula";

const c = (value: number) => ({ type: "CONST", value });
const v = (key: string) => ({ type: "VAR", key });

describe("feature formulas", () => {
  it("reads numbers, variables, operators and functions", () => {
    expect(parseFormula("2")).toEqual(c(2));
    expect(parseFormula("1,5")).toEqual(c(1.5));
    expect(parseFormula("-3")).toEqual(c(-3));
    expect(parseFormula("1 + proficiencyBonus")).toEqual({ type: "ADD", args: [c(1), v("proficiencyBonus")] });
    expect(parseFormula("a - b - c")).toEqual({ type: "SUBTRACT", args: [v("a"), v("b"), v("c")] });
    expect(parseFormula("1 + 2 * level.class")).toEqual({ type: "ADD", args: [c(1), { type: "MULTIPLY", args: [c(2), v("level.class")] }] });
    expect(parseFormula("max(1, ability.wis.modifier)")).toEqual({ type: "MAX", args: [c(1), v("ability.wis.modifier")] });
    expect(parseFormula("floor(level.class / 2)")).toEqual({ type: "FLOOR", args: [{ type: "DIVIDE", args: [v("level.class"), c(2)] }] });
  });

  it("refuses what isn't a formula", () => {
    for (const text of ["", " ", "1 +", "(1", "floor(1, 2)", "max", "foo(1)", "1 2", "#"]) expect(parseFormula(text)).toBeNull();
  });

  it("prints stored expressions so they read back the same", () => {
    const samples = [
      "1 + proficiencyBonus",
      "a - (b - c)",
      "(a + b) + c",
      "(a + b) * 2",
      "a - b + c",
      "-x",
      "-(a + b) * 2",
      "max(1, ability.cha.modifier)",
      "ceil(level.class / 2) + 1",
      "2 * (-3)",
    ];
    for (const text of samples) {
      const expression = parseFormula(text);
      expect(expression).not.toBeNull();
      expect(parseFormula(printFormula(expression))).toEqual(expression);
    }
    expect(printFormula({ type: "ADD", args: [c(1), v("proficiencyBonus")] })).toBe("1 + proficiencyBonus");
    expect(printFormula({ type: "SUBTRACT", args: [c(0), c(2)] })).toBe("0 - 2");
  });

  it("names unknown variables", () => {
    const allowed = new Set(["proficiencyBonus"]);
    expect(checkFormula("1 + proficiencyBonus", allowed)).toBeNull();
    expect(checkFormula("1 + level", allowed)).toEqual({ key: "unknownVariable", params: { name: "level" } });
    expect(checkFormula("1 +", allowed)).toEqual({ key: "formula" });
  });
});
