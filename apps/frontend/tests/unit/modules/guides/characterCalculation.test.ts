import { describe, expect, it } from "vitest";

import { characterCalculations } from "@/modules/guides/templates/characterCalculation";
import { fieldNamesOf, SHEETS } from "@/modules/guides/templates/sheets";

/** Runs the PDF's scripts in their order, the way a PDF reader does after every change. */
function calculate(entered: Record<string, string>, decimalSign: "," | "." = ","): Record<string, string> {
  const values: Record<string, string> = Object.fromEntries(fieldNamesOf(SHEETS.characterSheet).map((name) => [name, ""]));
  for (const [name, value] of Object.entries(entered)) {
    if (!(name in values)) throw new Error(`no field ${name}`);
    values[name] = value;
  }
  const doc = {
    getField(name: string) {
      if (!(name in values)) throw new Error(`no field ${name}`);
      return { value: values[name] };
    },
  };
  for (const { field, script } of characterCalculations(decimalSign)) {
    const event = { value: "" };
    new Function("event", script).call(doc, event);
    values[field] = event.value;
  }
  return values;
}

const rogue = {
  "basics.level": "5",
  "abilities.str.score": "8",
  "abilities.dex.score": "17",
  "abilities.wis.score": "13",
  "abilities.int.score": "16",
};

describe("calculations of the character sheet PDF", () => {
  it("leaves an empty sheet empty", () => {
    expect(Object.values(calculate({})).every((value) => value === "")).toBe(true);
  });

  it.each([
    ["1", "+2"],
    ["4", "+2"],
    ["5", "+3"],
    ["17", "+6"],
    ["20", "+6"],
    ["0", ""],
  ])("level %s has the proficiency bonus %s", (level, bonus) => {
    expect(calculate({ "basics.level": level })["combat.proficiencyBonus"]).toBe(bonus);
  });

  it.each([
    ["1", "-5"],
    ["8", "-1"],
    ["9", "-1"],
    ["10", "+0"],
    ["17", "+3"],
    ["30", "+10"],
  ])("score %s has the modifier %s", (score, modifier) => {
    expect(calculate({ "abilities.con.score": score })["abilities.con.modifier"]).toBe(modifier);
  });

  it("adds proficiency, expertise and extras", () => {
    const values = calculate({
      ...rogue,
      "saves.dex.proficient": "Yes",
      "saves.dex.extra": "+1",
      "saves.str.proficient": "Off",
      "skills.stealth.proficient": "Yes",
      "skills.stealth.expertise": "Yes",
      "skills.perception.proficient": "Yes",
      "combat.initiativeExtra": "2",
      "combat.passivePerceptionExtra": "5",
    });
    expect(values).toMatchObject({
      "saves.dex.bonus": "+7",
      "saves.str.bonus": "-1",
      "skills.stealth.bonus": "+9",
      "skills.acrobatics.bonus": "+3",
      "skills.perception.bonus": "+4",
      "combat.initiative": "+5",
      "combat.passivePerception": "19",
    });
  });

  it("calculates spellcasting from the chosen ability", () => {
    expect(calculate({ ...rogue, "spellcasting.ability": "int", "spellcasting.attackBonusExtra": "1" })).toMatchObject({ "spellcasting.saveDc": "14", "spellcasting.attackBonus": "+7" });
    expect(calculate(rogue)["spellcasting.saveDc"]).toBe("");
  });

  it("adds up the inventory's weight, shown with the sheet's decimal sign", () => {
    expect(calculate({ "inventory.1.weight": "0,5", "inventory.1.count": "3", "inventory.48.weight": "2" })["load.total"]).toBe("3,5");
    expect(calculate({ "inventory.2.weight": "0.1", "inventory.2.count": "3" }, ".")["load.total"]).toBe("0.3");
  });

  it("counts equipment, quick access and inventory into the total weight", () => {
    const values = calculate({ "equipment.1.weight": "5", "quickAccess.1.weight": "0,25", "quickAccess.1.count": "2", "inventory.1.weight": "1", "inventory.1.count": "10" });
    expect(values).toMatchObject({ "load.equipment": "5", "load.total": "15,5" });
  });

  it("shows nothing for a proficient roll without a level", () => {
    const values = calculate({ "abilities.dex.score": "14", "saves.dex.proficient": "Yes" });
    expect(values["saves.dex.bonus"]).toBe("");
    expect(values["skills.stealth.bonus"]).toBe("+2");
  });
});
