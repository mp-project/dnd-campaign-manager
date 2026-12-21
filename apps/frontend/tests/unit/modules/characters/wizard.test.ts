import { beforeEach, describe, expect, it } from "vitest";

import { blankBuild } from "@/modules/characters/build";
import { type CharacterDraft, dropDraft, readDraft, writeDraft } from "@/modules/characters/characterDraft";
import { backgroundEquipment, classEquipment, startingEquipmentBody } from "@/modules/characters/startingEquipment";
import { type Missing, stepStates, WIZARD_STEPS, type WizardStep } from "@/modules/characters/wizardSteps";

const steps = (["species", "classes", "abilities", "summary"] as const).map((id) => ({ id, label: id }));
const missingWith = (parts: Partial<Record<WizardStep, boolean>>) =>
  Object.fromEntries(
    WIZARD_STEPS.map((id): [WizardStep, Missing[]] => [id, parts[id] === undefined ? [] : [{ anchor: id, label: id, required: parts[id]! }]]),
  ) as Record<WizardStep, Missing[]>;

describe("the steps of the wizard", () => {
  it("shows what was left open and leads back to every step visited", () => {
    const shown = stepStates(steps, "abilities", ["species", "classes", "abilities"], missingWith({ classes: false }));

    expect(shown.map((step) => step.state)).toEqual(["done", "open", "current", "ahead"]);
    expect(shown.map((step) => step.reachable)).toEqual([true, true, true, false]);
  });

  it("closes the steps behind one that lacks something required", () => {
    const shown = stepStates(steps, "species", ["species", "classes", "abilities"], missingWith({ classes: true }));

    expect(shown.map((step) => step.reachable)).toEqual([true, true, false, false]);
  });
});

type ClassOptions = Parameters<typeof classEquipment>[0];
type BackgroundOptions = Parameters<typeof backgroundEquipment>[0];

describe("starting equipment", () => {
  const options = [
    {
      code: "a",
      entries: [
        { entryType: "FIXED_ITEM", choiceGroup: "weapon", itemAssetId: "rapier", choiceCount: null },
        { entryType: "ITEM_CHOICE", choiceGroup: "weapon", itemAssetId: null, choiceCount: 2 },
        { entryType: "FIXED_ITEM", choiceGroup: null, itemAssetId: "dagger", choiceCount: null },
      ],
    },
  ] as unknown as ClassOptions;
  const taken = (alternatives: Record<string, number>, picks: Record<string, string[]> = {}) => ({ optionCode: "a", alternatives, picks });

  it("is complete once every alternative is decided and its items are picked", () => {
    expect(classEquipment([], null)).toBe("none");
    expect(classEquipment(options, null)).toBe("nothing");
    expect(classEquipment(options, taken({}))).toBe("incomplete");
    expect(classEquipment(options, taken({ weapon: 0 }))).toBe("complete");
    expect(classEquipment(options, taken({ weapon: 1 }, { 1: ["club", ""] }))).toBe("incomplete");
    expect(classEquipment(options, taken({ weapon: 1 }, { 1: ["club", "mace"] }))).toBe("complete");
  });

  it("asks for the background's choices", () => {
    const offered = [{ code: "b", entries: [{ key: "symbol", itemAssetId: null }, { key: "book", itemAssetId: "book" }] }] as unknown as BackgroundOptions;

    expect(backgroundEquipment(offered, { optionCode: "b", itemChoices: {} })).toBe("incomplete");
    expect(backgroundEquipment(offered, { optionCode: "b", itemChoices: { symbol: "amulet" } })).toBe("complete");
  });

  it("sends no empty picks, and nothing when nothing is taken", () => {
    expect(startingEquipmentBody({ class: null, background: null })).toBeNull();
    expect(startingEquipmentBody({ class: taken({}, { 1: ["club", ""] }), background: null })?.class?.picks).toEqual({ 1: ["club"] });
  });
});

describe("the draft of a new character", () => {
  const draft: CharacterDraft = {
    build: blankBuild(),
    method: "FREE",
    pool: [],
    equipment: { class: null, background: null },
    name: "Mira",
    summary: "",
    playerId: "",
    step: "classes",
    visited: ["species", "classes"],
    savedAt: "2026-12-20T18:00:00.000Z",
  };
  beforeEach(() => localStorage.clear());

  it("is kept per account and campaign until dropped", () => {
    expect(writeDraft("account", "campaign", draft)).toBe(true);
    expect(readDraft("account", "campaign")).toMatchObject(draft);
    expect(readDraft("other", "campaign")).toBeNull();

    dropDraft("account", "campaign");
    expect(readDraft("account", "campaign")).toBeNull();
  });

  it("is ignored when it is broken or of another version", () => {
    localStorage.setItem("questaria.characterDraft.account.campaign", "{");
    expect(readDraft("account", "campaign")).toBeNull();
    localStorage.setItem("questaria.characterDraft.account.campaign", JSON.stringify({ ...draft, version: 0 }));
    expect(readDraft("account", "campaign")).toBeNull();
  });
});
