import { describe, expect, it } from "vitest";

import {
  blankRulesetForm,
  checkRuleset,
  createRulesetBodyOf,
  rulesetChangesOf,
  usualProficiencyBonus,
  withTables,
} from "@/modules/official/rulesetEditing";

const filled = () => ({ ...blankRulesetForm(), code: "TEST_2024", name: "Test", editionYear: "2024", licenseCode: "CC-BY-4.0" });

describe("ruleset editing", () => {
  it("starts with the usual proficiency bonus", () => {
    expect([1, 4, 5, 9, 13, 17, 20].map(usualProficiencyBonus)).toEqual([2, 2, 3, 4, 5, 6, 6]);
    expect(blankRulesetForm().levels[4]?.proficiencyBonus).toBe("3");
  });

  it("refuses what the API refuses, at the field", () => {
    expect(checkRuleset({ ...filled(), code: "kleiner code" })).toEqual({ code: "invalid", slots: "required" });
    const form = filled();
    form.slots[0]![0] = "2";
    form.levels[3]!.experienceThreshold = "-5";
    expect(checkRuleset({ ...form, editionYear: "24" })).toEqual({ editionYear: "invalid", levels: "invalid" });
  });

  it("sends every level and only the filled slot cells", () => {
    const form = filled();
    form.slots[0]![0] = "2";
    form.slots[2]![1] = "0";
    form.levels[1]!.experienceThreshold = "300";
    const body = createRulesetBodyOf(form);

    expect(body.levelProgressions).toHaveLength(20);
    expect(body.levelProgressions[1]).toEqual({ characterLevel: 2, proficiencyBonus: 2, experienceThreshold: 300 });
    expect(body.levelProgressions[0]?.experienceThreshold).toBeNull();
    expect(body.spellSlotProgressions).toEqual([
      { casterLevel: 1, slotLevel: 1, slotCount: 2 },
      { casterLevel: 3, slotLevel: 2, slotCount: 0 },
    ]);
    expect(body).not.toHaveProperty("description");
  });

  it("takes another ruleset's tables and keeps the texts", () => {
    const taken = withTables(filled(), {
      levelProgressions: [{ characterLevel: 1, proficiencyBonus: 3, experienceThreshold: 0 }],
      spellSlotProgressions: [{ casterLevel: 5, slotLevel: 3, slotCount: 2 }],
    });

    expect(taken.name).toBe("Test");
    expect(taken.levels[0]).toEqual({ proficiencyBonus: "3", experienceThreshold: "0" });
    expect(taken.slots[4]![2]).toBe("2");
  });

  it("sends only changed details with the version", () => {
    const stored = { name: "A", description: "", attribution: "x", status: "ACTIVE" as const };

    expect(rulesetChangesOf(stored, stored, 3)).toBeNull();
    expect(rulesetChangesOf({ ...stored, attribution: " ", status: "ARCHIVED" }, stored, 3)).toEqual({
      attribution: null,
      status: "ARCHIVED",
      expectedVersion: 3,
    });
  });
});
