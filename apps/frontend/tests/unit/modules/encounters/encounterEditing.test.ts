import { describe, expect, it } from "vitest";

import type { FullEncounter } from "@/modules/encounters/api";
import {
  blankEncounterForm,
  changesOf,
  checkEncounter,
  createBodyOf,
  encounterFormOf,
  formPathOf,
  sectionOf,
} from "@/modules/encounters/encounterEditing";

const WOLF = "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const DAGGER = "4f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const GUARD = "7f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

const stored = {
  view: "FULL",
  id: "5f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  assetId: "6f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  version: 3,
  assetVersion: 2,
  name: "Hinterhalt am Mühlbach",
  summary: null,
  status: "ACTIVE",
  type: "COMBAT",
  state: "PLANNED",
  outcome: null,
  locationAssetId: null,
  opposingAlignment: "EVIL",
  triggerTiming: null,
  triggerText: null,
  playlistAssetId: null,
  soundAssetIds: [],
  description: "",
  gmNotes: null,
  difficultyOverride: null,
  partySize: null,
  partyLevel: null,
  phases: [{ key: "phase_1", name: "Anschleichen", text: "" }],
  challenges: [{ key: "check_1", name: "Spuren lesen", ability: "wis", skill: "survival", dc: 12, note: null }],
  monsters: [{ monsterAssetId: WOLF, count: 4 }],
  npcs: [{ npcAssetId: GUARD, side: "ALLY" }],
  rewards: {
    experienceFromMonsters: true,
    experience: null,
    coins: [{ currency: "GP", amount: "2d6 x 10" }],
    items: [{ itemAssetId: DAGGER, quantity: "1" }],
    other: null,
    reputation: [{ subjectAssetId: GUARD, victory: 5, defeat: null }],
  },
  battlemap: null,
  references: [],
} as unknown as FullEncounter;

describe("encounter editing", () => {
  it("fills the form from the encounter, numbers as text and no group of its own", () => {
    const form = encounterFormOf(stored, null);
    expect(form).toMatchObject({ audience: "GM", ownParty: false, opposingAlignment: "EVIL", triggerTiming: "" });
    expect(form.monsters[0]).toMatchObject({ monsterAssetId: WOLF, count: "4" });
    expect(form.challenges[0]).toMatchObject({ ability: "wis", skill: "survival", dc: "12", note: "" });
    expect(form.coins.GP).toBe("2d6 x 10");
    expect(form.reputation[0]).toMatchObject({ victory: "5", defeat: "" });
  });

  it("sends only what changed, the reward as one part and dice in the API's terms", () => {
    const base = encounterFormOf(stored, null);
    const form = encounterFormOf(stored, null);
    form.coins.SP = "3W6";
    expect(changesOf(form, base)).toEqual({
      rewards: {
        experienceFromMonsters: true,
        experience: null,
        coins: [
          { currency: "SP", amount: "3d6" },
          { currency: "GP", amount: "2d6 x 10" },
        ],
        items: [{ itemAssetId: DAGGER, quantity: "1" }],
        other: null,
        reputation: [{ subjectAssetId: GUARD, victory: 5, defeat: null }],
      },
    });
  });

  it("sends the group whole, and both empty once it is the campaign's again", () => {
    const base = encounterFormOf(stored, null);
    const form = encounterFormOf(stored, null);
    form.ownParty = true;
    form.partySize = "5";
    form.partyLevel = "3";
    expect(changesOf(form, base)).toEqual({ partySize: 5, partyLevel: 3 });

    const own = encounterFormOf({ ...stored, partySize: 5, partyLevel: 3 } as FullEncounter, null);
    const again = encounterFormOf({ ...stored, partySize: 5, partyLevel: 3 } as FullEncounter, null);
    again.partyLevel = "4";
    expect(changesOf(again, own)).toEqual({ partySize: 5, partyLevel: 4 });
    again.ownParty = false;
    expect(changesOf(again, own)).toEqual({ partySize: null, partyLevel: null });
  });

  it("forgets an own experience value once it comes from the monsters", () => {
    const form = encounterFormOf(stored, null);
    form.experienceFromMonsters = false;
    form.experience = "300";
    expect(createBodyOf(form).rewards).toMatchObject({ experienceFromMonsters: false, experience: 300 });
    form.experienceFromMonsters = true;
    expect(createBodyOf(form).rewards).toMatchObject({ experienceFromMonsters: true, experience: null });
  });

  it("creates without empty values", () => {
    const form = blankEncounterForm();
    form.name = " Rätsel der Glocken ";
    const body = createBodyOf(form);
    expect(body).toMatchObject({ name: "Rätsel der Glocken", type: "COMBAT", status: "ACTIVE", monsters: [] });
    for (const key of ["locationAssetId", "triggerTiming", "partySize", "partyLevel", "difficultyOverride", "battlemap"]) {
      expect(body).not.toHaveProperty(key);
    }
  });

  it("checks rows at their fields", () => {
    const form = blankEncounterForm();
    form.monsters = [{ key: "m_1", monsterAssetId: null, count: "0" }];
    form.challenges = [{ key: "check_1", name: "", ability: "", skill: "", dc: "50", note: "" }];
    form.coins.GP = "zwei";
    form.rewardItems = [{ key: "r_1", itemAssetId: DAGGER, quantity: "1d7" }];
    form.ownParty = true;
    form.reputation = [{ key: "rep_1", subjectAssetId: GUARD, victory: "", defeat: "" }];
    const issues = checkEncounter(form);
    expect(issues.get("name")?.key).toBe("nameRequired");
    expect(issues.get("monsters.m_1.monster")?.key).toBe("required");
    expect(issues.get("monsters.m_1.count")).toEqual({ key: "range", params: { min: 1, max: 100 } });
    expect(issues.get("challenges.check_1.name")?.key).toBe("required");
    expect(issues.get("challenges.check_1.dc")?.key).toBe("range");
    expect(issues.get("rewards.coins.GP")?.key).toBe("quantity");
    expect(issues.get("rewards.items.r_1.quantity")?.key).toBe("quantity");
    expect(issues.get("partySize")?.key).toBe("required");
    expect(issues.get("rewards.reputation.rep_1.victory")?.key).toBe("pointsRequired");
  });

  it("sends the grid with offsets as fractions, and null once it is removed", () => {
    const withGrid = { ...stored, battlemap: { cellsAcross: 24, offsetX: 0.25, offsetY: 0, showGrid: true, color: "LIGHT", opacity: 40 } } as FullEncounter;
    const base = encounterFormOf(withGrid, null);
    const form = encounterFormOf(withGrid, null);
    expect(form.grid).toMatchObject({ offsetX: 25, offsetY: 0 });
    expect(changesOf(form, base)).toEqual({});
    form.grid.offsetY = 50;
    expect(changesOf(form, base)).toEqual({ battlemap: { cellsAcross: 24, offsetX: 0.25, offsetY: 0.5, showGrid: true, color: "LIGHT", opacity: 40 } });
    form.hasGrid = false;
    expect(changesOf(form, base)).toEqual({ battlemap: null });
  });

  it("creates with a grid only once one is laid", () => {
    const form = blankEncounterForm();
    form.name = "Brücke";
    expect(createBodyOf(form)).not.toHaveProperty("battlemap");
    form.hasGrid = true;
    expect(createBodyOf(form).battlemap).toMatchObject({ cellsAcross: 24, offsetX: 0 });
  });

  it("finds the field and section of an API path", () => {
    const form = encounterFormOf(stored, null);
    expect(formPathOf(["monsters", "0", "monsterAssetId"], form)).toBe("monsters.m_1.monster");
    expect(formPathOf(["rewards", "items", "0", "itemAssetId"], form)).toBe("rewards.items.r_1.item");
    expect(formPathOf(["rewards", "coins", "0", "amount"], form)).toBe("rewards.coins.GP");
    expect(formPathOf(["npcs", "0", "npcAssetId"], form)).toBe("npcs.n_1.npc");
    expect(sectionOf("monsters.m_1.count")).toBe("opponents");
    expect(sectionOf("partyLevel")).toBe("opponents");
    expect(sectionOf("npcs.n_1.npc")).toBe("persons");
    expect(sectionOf("challenges.check_1.dc")).toBe("course");
    expect(sectionOf("triggerText")).toBe("setting");
    expect(sectionOf("battlemap")).toBe("battlemap");
    expect(sectionOf("rewards.reputation.rep_1.subject")).toBe("rewards");
  });
});
