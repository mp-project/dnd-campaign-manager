import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";

import type { CharacterChoice } from "@/modules/characters/api";
import { useChoiceText } from "@/modules/characters/choiceText";

import { mountWithApp } from "../../helpers/mount";

async function titleOf(choice: Partial<CharacterChoice>) {
  const component = defineComponent({
    setup() {
      const { title } = useChoiceText(null, []);
      return () => h("p", title({ kind: "OPTIONS", label: null, choiceType: null, source: "CLASS", ...choice } as CharacterChoice));
    },
  });
  return (await mountWithApp(component)).wrapper.text();
}

describe("choice titles", () => {
  it("names a class choice after what is chosen", async () => {
    expect(await titleOf({ choiceType: "WEAPON_MASTERY" })).toBe("Waffenbeherrschung");
    expect(await titleOf({ source: "SUBCLASS", choiceType: "FIGHTING_STYLE" })).toBe("Kampfstil");
  });

  it("prefers the choice's own name and stays general for other sources", async () => {
    expect(await titleOf({ source: "FEAT", label: "Begabt", choiceType: "PROFICIENCY" })).toBe("Begabt");
    expect(await titleOf({ source: "FEAT", choiceType: "PROFICIENCY" })).toBe("Auswahl");
  });
});
