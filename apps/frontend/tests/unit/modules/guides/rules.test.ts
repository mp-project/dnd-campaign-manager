import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { CHALLENGE_RATING_CODES, CHALLENGE_RATINGS } from "@/core/rules/vocabulary";
import {
  abilityModifierOf,
  LEVEL_EXPERIENCE,
  levelOf,
  pointCostOf,
  proficiencyBonusOf,
  rateEncounter,
  STANDARD_ARRAY,
} from "@/modules/guides/tools/rules";

import { rateEncounter as backendRateEncounter } from "../../../../../backend/src/core/rules/encounterDifficulty";

const BACKEND = join(import.meta.dirname, "../../../../../backend/src");

/**
 * The public tools compute with a copy of the backend's rules (they never ask the API): these
 * tests keep the copy equal to the backend.
 */
describe("the tools' copy of the rules", () => {
  const monsterSets = [
    [],
    [{ rating: "1/4", count: 4 }, { rating: "1/2", count: 1 }],
    [{ rating: "5", count: 1 }],
    [{ rating: "1", count: 2 }],
    [{ rating: "1/8", count: 12 }],
    [{ rating: "2", count: 3 }, { rating: "4", count: 1 }],
    [{ rating: "0", count: 20 }],
    [{ rating: "17", count: 1 }, { rating: "8", count: 4 }],
  ] as const;

  it("rates every encounter like the backend in both editions", () => {
    for (const [edition, method] of [["2014", "DMG_2014"], ["2024", "DMG_2024"]] as const) {
      for (let level = 1; level <= 20; level += 1) {
        for (const size of [1, 2, 3, 4, 5, 6, 8]) {
          for (const monsters of monsterSets) {
            const ours = rateEncounter(edition, { size, level }, monsters);
            const theirs = backendRateEncounter(
              method,
              { size, level },
              monsters.map((monster) => ({ experience: CHALLENGE_RATINGS[monster.rating].experience, count: monster.count })),
            );
            expect({ ...ours, method }).toEqual(theirs);
          }
        }
      }
    }
  });

  it("knows the level table of the default rulesets", () => {
    const source = readFileSync(join(BACKEND, "modules/ruleset/defaults/DefaultRulesetData.ts"), "utf8");
    const table = /experienceThresholds2014 = \[([^\]]+)\]/.exec(source)?.[1] ?? "";
    const backend = table
      .split(",")
      .map((value) => value.replace(/[\s_]/g, ""))
      .filter(Boolean)
      .map(Number);
    expect(LEVEL_EXPERIENCE).toEqual(backend);
  });

  it("has the challenge ratings of the backend", () => {
    const source = readFileSync(join(BACKEND, "core/rules/vocabulary.ts"), "utf8");
    for (const code of CHALLENGE_RATING_CODES) {
      expect(source).toContain(`"${code}": { experience: ${CHALLENGE_RATINGS[code].experience.toLocaleString("en-US").replace(/,/g, "_")}, proficiencyBonus: ${CHALLENGE_RATINGS[code].proficiencyBonus} }`);
    }
  });
});

describe("levels and ability scores", () => {
  it("finds the level and the experience still missing", () => {
    expect(levelOf(0)).toEqual({ level: 1, toNext: 300 });
    expect(levelOf(2_700)).toEqual({ level: 4, toNext: 3_800 });
    expect(levelOf(354_999)).toEqual({ level: 19, toNext: 1 });
    expect(levelOf(400_000)).toEqual({ level: 20, toNext: null });
  });

  it("raises the proficiency bonus every four levels", () => {
    expect([1, 4, 5, 8, 9, 13, 17, 20].map(proficiencyBonusOf)).toEqual([2, 2, 3, 3, 4, 5, 6, 6]);
  });

  it("prices the standard array at exactly 27 points", () => {
    expect(STANDARD_ARRAY.reduce((sum, score) => sum + pointCostOf(score), 0)).toBe(27);
    expect([8, 13, 14, 15].map(pointCostOf)).toEqual([0, 5, 7, 9]);
  });

  it("rounds modifiers down", () => {
    expect([1, 8, 9, 10, 15, 20].map(abilityModifierOf)).toEqual([-5, -1, -1, 0, 2, 5]);
  });
});
