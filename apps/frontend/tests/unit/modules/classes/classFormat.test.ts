import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";

import type { ClassDetail } from "@/modules/classes/api";
import { classAssets, useClassFormat } from "@/modules/classes/format";

import { mountWithApp } from "../../helpers/mount";

async function withFormat(): Promise<ReturnType<typeof useClassFormat>> {
  let format: ReturnType<typeof useClassFormat> | undefined;
  await mountWithApp(
    defineComponent({
      setup() {
        format = useClassFormat();
        return () => h("div");
      },
    }),
  );
  return format!;
}

const AXE = "00000000-0000-4000-8000-000000000001";
const RAGE = "00000000-0000-4000-8000-000000000002";
const LIST = "00000000-0000-4000-8000-000000000003";
const names: Record<string, string> = { [AXE]: "Zweihandaxt", [RAGE]: "Kampfrausch" };
const nameOf = (id: string | null) => (id ? (names[id] ?? "(nicht sichtbar)") : "(nicht sichtbar)");

type Rule = ClassDetail["proficiencies"][number];
type Option = ClassDetail["startingEquipment"][number];
type Entry = Option["entries"][number];
const rule = (part: Partial<Rule>): Rule =>
  ({ key: "r", acquisitionMode: "STARTING_CLASS", proficiencyType: "SKILL", selectionMode: "FIXED", choiceCount: null, displayOrder: 0, options: [], ...part }) as Rule;
const entry = (part: Partial<Entry>): Entry =>
  ({ entryType: "FIXED_ITEM", itemAssetId: null, quantity: 1, choiceGroup: null, choiceCount: null, typedFilter: null, ...part }) as Entry;

describe("class format", () => {
  it("names hit die, primary abilities, saving throws and spellcasting", async () => {
    const format = await withFormat();

    expect(format.hitDie("D10")).toBe("W10");
    expect(format.primaryAbilities({ combinationMode: "ANY", abilities: ["str", "dex"] })).toBe("Stärke oder Geschicklichkeit");
    expect(format.primaryAbilities({ combinationMode: "ALL", abilities: ["str", "cha"] })).toBe("Stärke und Charisma");
    expect(format.savingThrows(["str", "con"])).toBe("Stärke und Konstitution");
    expect(format.casting("HALF")).toBe("Halbe Zauberwirkung");
    expect(format.casting("PACT", true)).toBe("Pakt");
    // A kind the app doesn't know shows as stored.
    expect(format.casting("RITUAL_ONLY")).toBe("RITUAL_ONLY");
  });

  it("names proficiencies by their type, assets by name, choices with their count", async () => {
    const format = await withFormat();

    expect(
      format.proficiency(rule({ proficiencyType: "ARMOR", options: [{ code: "light", assetId: null }, { code: "shield", assetId: null }] }), nameOf),
    ).toBe("Leichte Rüstung und Schilde");
    expect(format.proficiency(rule({ proficiencyType: "WEAPON", options: [{ code: "martial", assetId: null }, { code: null, assetId: AXE }] }), nameOf)).toBe(
      "Kriegswaffen und Zweihandaxt",
    );
    expect(
      format.proficiency(
        rule({ selectionMode: "CHOOSE", choiceCount: 2, options: [{ code: "athletics", assetId: null }, { code: "perception", assetId: null }, { code: "survival", assetId: null }] }),
        nameOf,
      ),
    ).toBe("2 aus Athletik, Wahrnehmung oder Überlebenskunst");
    // Players may see none of the options of a choice.
    expect(format.proficiency(rule({ selectionMode: "CHOOSE", choiceCount: 1, options: [] }), nameOf)).toBe("1 nach Wahl");
    expect(format.proficiency(rule({ proficiencyType: "TOOL", options: [{ code: "own-code", assetId: null }] }), nameOf)).toBe("own-code");
  });

  it("writes an equipment option with alternatives of a group and its money", async () => {
    const format = await withFormat();
    const option = {
      code: "a",
      name: "A",
      optionType: "MIXED",
      currencyAmount: 15,
      currencyCode: "GP",
      displayOrder: 0,
      entries: [
        entry({ itemAssetId: AXE, quantity: 1, choiceGroup: "weapon" }),
        entry({ entryType: "ITEM_CHOICE", choiceCount: 2, choiceGroup: "weapon", typedFilter: { categories: ["simple-weapon"], codes: [] } }),
        entry({ entryType: "TOOL_CHOICE", choiceCount: 1 }),
      ],
    } as Option;

    expect(format.equipment(option, nameOf)).toBe(
      "1 × Zweihandaxt oder 2 Gegenstände nach Wahl (simple-weapon), 1 Werkzeug nach Wahl und 15 GM",
    );
  });

  it("shows the values of the class table by their type", async () => {
    const format = await withFormat();

    expect(format.trackValue({ valueType: "INTEGER", unit: null }, 3)).toBe("3");
    expect(format.trackValue({ valueType: "BONUS", unit: null }, 2)).toBe("+2");
    expect(format.trackValue({ valueType: "DIE", unit: null }, { count: 1, faces: 6 })).toBe("1W6");
    expect(format.trackValue({ valueType: "TEXT", unit: "x" }, "Unbegrenzt")).toBe("Unbegrenzt x");
    expect(format.trackValue({ valueType: "INTEGER", unit: null }, undefined)).toBe("–");
    expect(format.multiclassRequirements({ combinationMode: "ANY", abilityRequirements: [{ ability: "str", minimum: 13 }, { ability: "dex", minimum: 13 }] })).toBe(
      "Stärke 13 oder Geschicklichkeit 13",
    );
  });

  it("collects every asset a class names", () => {
    expect(
      classAssets({
        levels: [{ featureGrants: [{ featureAssetId: RAGE, targetFeatureAssetId: null }] }],
        proficiencies: [{ options: [{ assetId: AXE }, { assetId: null }] }],
        startingEquipment: [{ entries: [{ itemAssetId: AXE }] }],
        choices: [],
        spellcasting: { spellListAssetId: LIST },
      }),
    ).toEqual([RAGE, AXE, AXE, LIST]);
  });
});
