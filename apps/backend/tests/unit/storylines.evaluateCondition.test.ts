import { type ConditionFacts, evaluateCondition } from "#src/modules/storylines/domain/evaluateCondition";
import type { StorylineCondition } from "#src/modules/storylines/domain/StorylineCondition";

const facts = (overrides: Partial<ConditionFacts> = {}): ConditionFacts => ({
  played: new Map(),
  flags: new Map(),
  quests: new Map(),
  tiers: new Map(),
  ...overrides,
});

const flag = (flagId: string): StorylineCondition => ({ type: "FLAG", flagId });
const resultOf = (condition: StorylineCondition, given: ConditionFacts) => evaluateCondition(condition, given).result;

describe("evaluateCondition", () => {
  it("tells an outcome nobody noted from one that didn't happen", () => {
    const outcome: StorylineCondition = { type: "OUTCOME", sectionId: "gate", outcomeKeys: ["bribe", "talk"] };
    const played = (outcomeKeys: string[], undecided: boolean) =>
      facts({ played: new Map([["gate", { outcomeKeys: new Set(outcomeKeys), undecided }]]) });

    expect(resultOf(outcome, facts())).toBe("UNMET");
    expect(resultOf(outcome, played([], true))).toBe("UNKNOWN");
    expect(resultOf(outcome, played(["fight"], false))).toBe("UNMET");
    expect(resultOf(outcome, played(["bribe"], true))).toBe("MET");
  });

  it("names what a quest and a reputation stand at, and knows nothing of what is gone", () => {
    const quest: StorylineCondition = { type: "QUEST_STATE", questAssetId: "quest", states: ["COMPLETED"] };
    const tier: StorylineCondition = { type: "REPUTATION_TIER", subjectAssetId: "guild", minTier: "RESPECTED" };

    expect(evaluateCondition(quest, facts({ quests: new Map([["quest", "ACCEPTED"]]) }))).toEqual({
      result: "UNMET",
      facts: [{ path: "", result: "UNMET", actual: "ACCEPTED" }],
    });
    expect(resultOf(tier, facts({ tiers: new Map([["guild", "ALLIED"]]) }))).toBe("MET");
    expect(resultOf(tier, facts({ tiers: new Map([["guild", "NEUTRAL"]]) }))).toBe("UNMET");
    expect(resultOf(quest, facts())).toBe("UNKNOWN");
    expect(resultOf(tier, facts())).toBe("UNKNOWN");
  });

  it("lets an unknown fact matter only where it decides", () => {
    const given = facts({ flags: new Map([["on", true], ["off", false]]) });

    expect(resultOf({ type: "ALL", conditions: [flag("off"), flag("gone")] }, given)).toBe("UNMET");
    expect(resultOf({ type: "ALL", conditions: [flag("on"), flag("gone")] }, given)).toBe("UNKNOWN");
    expect(resultOf({ type: "ANY", conditions: [flag("on"), flag("gone")] }, given)).toBe("MET");
    expect(resultOf({ type: "ANY", conditions: [flag("off"), flag("gone")] }, given)).toBe("UNKNOWN");
    expect(resultOf({ type: "NOT", condition: flag("off") }, given)).toBe("MET");
    expect(resultOf({ type: "NOT", condition: flag("gone") }, given)).toBe("UNKNOWN");
  });

  it("gives every single condition with its own path, also where the group is decided already", () => {
    const given = facts({ flags: new Map([["on", true]]) });

    expect(
      evaluateCondition({ type: "ANY", conditions: [flag("on"), { type: "NOT", condition: flag("on") }] }, given).facts,
    ).toEqual([
      { path: "conditions.0", result: "MET", actual: null },
      { path: "conditions.1.condition", result: "MET", actual: null },
    ]);
  });
});
