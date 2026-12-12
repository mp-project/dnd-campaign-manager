import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";

import { type ConditionNames, conditionTests, conditionTree, type StorylineCondition, useConditionText } from "@/modules/storylines/conditions";

import { mountWithApp } from "../../helpers/mount";

const names = {
  sections: [{ id: "s1", name: "Am Hafen", outcomes: [{ key: "o1", label: "Bestechen" }, { key: "o2", label: "Kämpfen" }] }],
  references: [
    { assetId: "q1", assetType: "QUEST", name: "Die Erbin" },
    { assetId: "f1", assetType: "FACTION", name: "Hafenwache" },
  ],
  flags: [{ id: "m1", name: "Spur zum Leuchtturm" }],
} as unknown as ConditionNames;

async function withText(): Promise<ReturnType<typeof useConditionText>> {
  let text: ReturnType<typeof useConditionText> | undefined;
  await mountWithApp(
    defineComponent({
      setup() {
        text = useConditionText(() => names);
        return () => h("div");
      },
    }),
  );
  return text!;
}

const flag: StorylineCondition = { type: "FLAG", flagId: "m1" };
const quest: StorylineCondition = { type: "QUEST_STATE", questAssetId: "q1", states: ["COMPLETED", "FAILED"] };

describe("condition tree", () => {
  it("folds NOT into what it negates, twice cancelling out", () => {
    expect(conditionTree({ type: "NOT", condition: flag })).toEqual({ kind: "test", negated: true, test: flag });
    expect(conditionTree({ type: "NOT", condition: { type: "NOT", condition: flag } })).toEqual({ kind: "test", negated: false, test: flag });
    expect(conditionTree({ type: "NOT", condition: { type: "ANY", conditions: [flag, quest] } })).toMatchObject({
      kind: "group",
      mode: "ANY",
      negated: true,
    });
  });

  it("lists every test in reading order", () => {
    const tree = conditionTree({ type: "ALL", conditions: [flag, { type: "ANY", conditions: [quest, { type: "SECTION_PLAYED", sectionId: "s1" }] }] });

    expect(conditionTests(tree).map((node) => node.test.type)).toEqual(["FLAG", "QUEST_STATE", "SECTION_PLAYED"]);
  });
});

describe("condition text", () => {
  it("names each test in words", async () => {
    const text = await withText();

    expect(text.testText({ type: "FLAG", flagId: "m1" })).toBe("Merker „Spur zum Leuchtturm“ gesetzt");
    expect(text.testText({ type: "OUTCOME", sectionId: "s1", outcomeKeys: ["o1", "o2"] })).toBe("„Am Hafen“ endete mit „Bestechen“ oder „Kämpfen“");
    expect(text.testText({ type: "QUEST_STATE", questAssetId: "q1", states: ["COMPLETED", "FAILED"] })).toBe(
      "Quest „Die Erbin“: Abgeschlossen oder Gescheitert",
    );
    expect(text.testText({ type: "REPUTATION_TIER", subjectAssetId: "f1", minTier: "RESPECTED" })).toBe("Ruf bei „Hafenwache“ mindestens Geachtet");
  });

  it("never shows an id for something it can't name", async () => {
    const text = await withText();

    expect(text.testText({ type: "FLAG", flagId: "gone" })).not.toContain("gone");
    expect(text.testText({ type: "SECTION_PLAYED", sectionId: "gone" })).not.toContain("gone");
  });

  it("shortens a condition to its first test and how many more", async () => {
    const text = await withText();

    expect(text.short(flag)).toBe("Wenn: Merker „Spur zum Leuchtturm“ gesetzt");
    expect(text.short({ type: "NOT", condition: flag })).toBe("Wenn nicht: Merker „Spur zum Leuchtturm“ gesetzt");
    expect(text.short({ type: "ALL", conditions: [flag, quest] })).toBe("Wenn: Merker „Spur zum Leuchtturm“ gesetzt und 1 weitere");
    expect(text.short({ type: "ANY", conditions: [flag, quest] })).toBe("Eines davon: Merker „Spur zum Leuchtturm“ gesetzt (+1)");
    expect(text.short({ type: "NOT", condition: { type: "ALL", conditions: [flag, quest] } })).toBe(
      "Nicht alle davon: Merker „Spur zum Leuchtturm“ gesetzt (+1)",
    );
  });
});
