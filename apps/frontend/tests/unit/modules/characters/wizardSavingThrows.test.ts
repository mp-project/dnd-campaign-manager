import { describe, expect, it } from "vitest";

import type { CharacterSheet } from "@/modules/characters/api";
import WizardSavingThrows from "@/modules/characters/components/WizardSavingThrows.vue";

import { mountWithApp } from "../../helpers/mount";

const sheetWith = (proficient: readonly string[]) =>
  ({
    proficiencyBonus: { value: 2, computed: 2, overridden: false },
    savingThrows: ["str", "dex", "con", "int", "wis", "cha"].map((ability) => ({
      ability,
      proficient: proficient.includes(ability),
      value: proficient.includes(ability) ? 4 : -1,
      computed: 0,
      overridden: false,
    })),
  }) as unknown as CharacterSheet;

describe("saving throws in the wizard", () => {
  it("marks the abilities with the proficiency bonus and shows every value", async () => {
    const { wrapper } = await mountWithApp(WizardSavingThrows, { props: { sheet: sheetWith(["str", "con"]) } });
    const rows = wrapper.findAll("li").map((row) => row.text());

    expect(rows).toHaveLength(6);
    expect(rows.filter((row) => row.includes("●"))).toHaveLength(2);
    expect(rows[0]).toContain("+4");
    expect(rows[1]).toContain("−1");
    expect(wrapper.text()).toContain("+2");
  });

  it("stays away before a class sets any", async () => {
    const { wrapper } = await mountWithApp(WizardSavingThrows, { props: { sheet: sheetWith([]) } });

    expect(wrapper.find("li").exists()).toBe(false);
  });
});
