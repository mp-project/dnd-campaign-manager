import { describe, expect, it } from "vitest";

import type { FullQuest } from "@/modules/quests/api";
import { blankQuestForm, changesOf, checkQuest, createBodyOf, formPathOf, questFormOf, sectionOf } from "@/modules/quests/questEditing";

const GUARD = "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const DAGGER = "4f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

const stored = {
  view: "FULL",
  id: "5f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  assetId: "6f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  version: 3,
  assetVersion: 2,
  name: "Schmuggel am Nordtor",
  summary: null,
  status: "ACTIVE",
  type: "MAIN",
  state: "ACCEPTED",
  giverAssetId: GUARD,
  handInAssetId: null,
  locationAssetId: null,
  description: "",
  gmNotes: null,
  goals: [{ key: "g1", text: "Lagerhaus durchsuchen", done: false, optional: false, hidden: true }],
  prerequisites: [{ key: "p1", kind: "REPUTATION", subjectAssetId: GUARD, minPoints: 10 }],
  items: [{ itemAssetId: DAGGER, role: "NEEDED" }],
  rewards: {
    experience: 450,
    coins: [{ currency: "GP", amount: 120 }],
    items: [{ itemAssetId: DAGGER, quantity: 2 }],
    other: null,
    reputation: [{ subjectAssetId: GUARD, success: 15, failure: null }],
  },
  repeatable: true,
  maxRuns: 3,
  run: 1,
  references: [],
  progress: { done: 0, total: 1 },
} as unknown as FullQuest;

describe("quest editing", () => {
  it("fills the form from the quest, numbers as text", () => {
    const form = questFormOf(stored, null);
    expect(form).toMatchObject({ audience: "GM", experience: "450", maxRuns: "3", giverAssetId: GUARD });
    expect(form.coins.GP).toBe("120");
    expect(form.prerequisites[0]).toMatchObject({ kind: "REPUTATION", assetId: GUARD, minPoints: "10" });
    expect(form.reputation[0]).toMatchObject({ subjectAssetId: GUARD, success: "15", failure: "" });
  });

  it("sends only what changed, the reward as one part", () => {
    const base = questFormOf(stored, null);
    const form = questFormOf(stored, null);
    form.reputation[0]!.failure = "−10";
    expect(changesOf(form, base)).toEqual({
      rewards: {
        experience: 450,
        coins: [{ currency: "GP", amount: 120 }],
        items: [{ itemAssetId: DAGGER, quantity: 2 }],
        other: null,
        reputation: [{ subjectAssetId: GUARD, success: 15, failure: -10 }],
      },
    });
  });

  it("forgets the number of runs once the quest is no longer repeatable", () => {
    const base = questFormOf(stored, null);
    const form = questFormOf(stored, null);
    form.repeatable = false;
    expect(changesOf(form, base)).toEqual({ repeatable: false, maxRuns: null });
  });

  it("creates without empty values", () => {
    const form = blankQuestForm();
    form.name = " Licht im Tempel ";
    const body = createBodyOf(form);
    expect(body).toMatchObject({ name: "Licht im Tempel", type: "SIDE", status: "ACTIVE", repeatable: false });
    expect(body).not.toHaveProperty("giverAssetId");
    expect(body).not.toHaveProperty("maxRuns");
  });

  it("checks rows like the API, by row key", () => {
    const form = blankQuestForm();
    form.goals = [{ key: "g1", text: " ", done: false, optional: false, hidden: false }];
    form.prerequisites = [{ key: "p1", kind: "LEVEL", level: "21", assetId: null, state: "COMPLETED", minPoints: "", text: "" }];
    form.reputation = [{ key: "rep_1", subjectAssetId: GUARD, success: "0", failure: "" }];
    form.repeatable = true;
    form.maxRuns = "101";
    const issues = checkQuest(form);
    expect(issues.get("name")?.key).toBe("nameRequired");
    expect(issues.get("goals.g1.text")?.key).toBe("required");
    expect(issues.get("prerequisites.p1.level")?.key).toBe("range");
    expect(issues.get("rewards.reputation.rep_1.success")?.key).toBe("notZero");
    expect(issues.get("maxRuns")?.key).toBe("range");
  });

  it("asks for points on success or failure of a reputation change", () => {
    const form = blankQuestForm();
    form.name = "Q";
    form.reputation = [{ key: "rep_1", subjectAssetId: GUARD, success: "", failure: "" }];
    expect(checkQuest(form).get("rewards.reputation.rep_1.success")?.key).toBe("pointsRequired");
  });

  it("turns the API's paths into the form's fields and sections", () => {
    const form = questFormOf(stored, null);
    expect(formPathOf(["giverAssetId"], form)).toBe("giverAssetId");
    expect(formPathOf(["prerequisites", "0", "subjectAssetId"], form)).toBe("prerequisites.p1.asset");
    expect(formPathOf(["rewards", "reputation", "0", "subjectAssetId"], form)).toBe(`rewards.reputation.${form.reputation[0]!.key}.subject`);
    expect(sectionOf("giverAssetId")).toBe("parties");
    expect(sectionOf("rewards.items.r_1.item")).toBe("rewards");
    expect(sectionOf("maxRuns")).toBe("basics");
  });
});
