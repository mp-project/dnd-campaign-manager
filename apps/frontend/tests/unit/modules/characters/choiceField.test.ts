import { describe, expect, it } from "vitest";

import { SKILLS } from "@/core/rules/vocabulary";
import type { CharacterChoice } from "@/modules/characters/api";
import ChoiceField from "@/modules/characters/components/ChoiceField.vue";

import { mountWithApp } from "../../helpers/mount";

async function textOf(skills: readonly string[], source: CharacterChoice["source"] = "CLASS"): Promise<string> {
  const choice = {
    id: "skills",
    kind: "PROFICIENCY",
    choiceType: "SKILL",
    source,
    label: null,
    level: null,
    minimum: 2,
    maximum: 2,
    allocation: null,
    assetTypes: [],
    options: skills.map((value) => ({ value, label: null, assetId: null })),
  } as unknown as CharacterChoice;
  const { wrapper } = await mountWithApp(ChoiceField, { props: { choice, campaignId: "", selected: [], sourceName: "Barbar" } });

  return wrapper.text();
}

describe("skills a class offers", () => {
  it("says where further skills come from when the class offers only some", async () => {
    expect(await textOf(["athletics", "nature", "survival"])).toContain("bietet deine Klasse an");
  });

  it("stays silent when every skill is offered or another source asks", async () => {
    expect(await textOf(SKILLS)).not.toContain("bietet deine Klasse an");
    expect(await textOf(["athletics", "nature", "survival"], "BACKGROUND")).not.toContain("bietet deine Klasse an");
  });
});
