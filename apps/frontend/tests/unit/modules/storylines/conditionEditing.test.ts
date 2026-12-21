import { describe, expect, it } from "vitest";

import type { StorylineSectionSummary } from "@/modules/storylines/api";
import { blankGroup, blankTest, checkConditionTree, conditionOf, editTreeOf } from "@/modules/storylines/conditionEditing";
import type { StorylineCondition } from "@/modules/storylines/conditions";

const FLAG = "00000000-0000-4000-8000-000000000001";
const QUEST = "00000000-0000-4000-8000-000000000002";
const SCENE = "00000000-0000-4000-8000-000000000003";
const scene = { id: SCENE, name: "Am Tor", kind: "SCENE", status: "ACTIVE", actKey: null, outcomes: [{ key: "bribe", label: "Bestechen" }] } as unknown as StorylineSectionSummary;
const keysOf = (issues: Map<string, string>) => [...issues.values()];

describe("condition editor model", () => {
  it("reads a stored condition and writes the same back", () => {
    const stored: StorylineCondition = {
      type: "ANY",
      conditions: [
        { type: "FLAG", flagId: FLAG },
        { type: "NOT", condition: { type: "ALL", conditions: [{ type: "QUEST_STATE", questAssetId: QUEST, states: ["COMPLETED"] }, { type: "SECTION_PLAYED", sectionId: SCENE }] } },
      ],
    };
    expect(conditionOf(editTreeOf(stored))).toEqual(stored);
  });

  it("keeps a single test as it is and turns an empty tree into no condition", () => {
    const single: StorylineCondition = { type: "NOT", condition: { type: "FLAG", flagId: FLAG } };
    const tree = editTreeOf(single);
    expect(tree.kind).toBe("group");
    expect(tree.children).toHaveLength(1);
    expect(conditionOf(tree)).toEqual(single);
    expect(conditionOf(editTreeOf(null))).toBeNull();
  });

  it("names what a test still lacks and refuses empty groups", () => {
    const outcome = { ...blankTest("OUTCOME"), sectionId: SCENE };
    const quest = { ...blankTest("QUEST_STATE"), questAssetId: QUEST };
    const root = blankGroup("ALL", [blankTest("FLAG"), outcome, quest, blankGroup("ANY"), blankTest("REPUTATION_TIER")]);
    expect(keysOf(checkConditionTree(root, [scene]))).toEqual(["flagRequired", "outcomeRequired", "stateRequired", "emptyGroup", "subjectRequired"]);
  });

  it("counts negations into the depth, as the API does", () => {
    const deep = (negated: boolean) => {
      const inner = { ...blankGroup("ALL", [{ ...blankTest("FLAG"), flagId: FLAG }]), negated };
      return blankGroup("ALL", [blankGroup("ANY", [inner]), { ...blankTest("FLAG"), flagId: FLAG }]);
    };
    expect(keysOf(checkConditionTree(deep(false), []))).toEqual([]);
    expect(keysOf(checkConditionTree(deep(true), []))).toEqual(["tooDeep"]);
  });
});
