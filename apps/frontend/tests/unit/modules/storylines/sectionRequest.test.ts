import { describe, expect, it } from "vitest";

import type { Storyline } from "@/modules/storylines/api";
import type { StorylineCondition } from "@/modules/storylines/conditions";
import {
  blankOutcome,
  blankSectionForm,
  blankStep,
  blankVariant,
  changesOf,
  checkSection,
  createBodyOf,
  formPathOf,
  outcomesNamedIn,
  type SectionForm,
} from "@/modules/storylines/sectionEditing";

const keysOf = (issues: Map<string, { key: string }>) => Object.fromEntries([...issues].map(([path, issue]) => [path, issue.key]));
const storyline = { assetId: "own", structure: "BRANCHING", sections: [], connections: [] } as unknown as Storyline;
const named = (outcomeKeys: string[], sectionId = "scene"): StorylineCondition => ({ type: "OUTCOME", sectionId, outcomeKeys });

function sideScene(): SectionForm {
  return { ...blankSectionForm("SIDE"), name: "Am Hafen", entryCondition: { type: "FLAG", flagId: "f1" }, repeatable: true };
}

describe("what the scene editor sends", () => {
  it("creates without empty values and without the fields of other kinds", () => {
    const body = createBodyOf({ ...blankSectionForm("SCENE"), name: " Am Tor ", repeatable: true, nextStorylineAssetId: "next" }) as Record<string, unknown>;
    expect(body.name).toBe("Am Tor");
    expect(body).not.toHaveProperty("nextStorylineAssetId");
    expect(body).not.toHaveProperty("entryCondition");
    expect(body.repeatable).toBe(false);
  });

  it("clears entry condition and repeatable when a side scene becomes a scene", () => {
    const base = sideScene();
    const changes = changesOf({ ...base, kind: "SCENE" }, base);
    expect(changes).toMatchObject({ kind: "SCENE", entryCondition: null, repeatable: false, nextStorylineAssetId: null });
  });

  it("clears the next storyline when an end becomes a scene, and sends it along when it changes alone", () => {
    const base = { ...blankSectionForm("END"), name: "Der Pakt", endKind: "GOOD" as const, nextStorylineAssetId: "next" };
    expect(changesOf({ ...base, kind: "SCENE" }, base)).toMatchObject({ kind: "SCENE", endKind: null, nextStorylineAssetId: null });
    expect(changesOf({ ...base, nextStorylineAssetId: "other" }, base)).toEqual({ nextStorylineAssetId: "other" });
  });

  it("sends a variant's own parts trimmed and the ones like the scene as null", () => {
    const base = { ...blankSectionForm(), name: "Am Tor" };
    const variant = { ...blankVariant([], " Mit Wache "), key: "v1", gmNotes: "  geheim  ", steps: [{ ...blankStep([]), key: "s1", title: "Reden", duration: "15" }] };
    const changes = changesOf({ ...base, variants: [variant] }, base);
    expect(changes.variants).toEqual([
      expect.objectContaining({ key: "v1", label: "Mit Wache", gmNotes: "geheim", readAloud: null, description: null, steps: [expect.objectContaining({ key: "s1", title: "Reden", durationMinutes: 15 })] }),
    ]);
  });
});

describe("the API's issues at the scene editor's fields", () => {
  const form = { ...blankSectionForm(), name: "Am Tor" };
  form.variants = [{ ...blankVariant([], "Mit Wache"), key: "v1", steps: [{ ...blankStep([]), key: "s1" }] }];
  form.steps = [{ ...blankStep([]), key: "t1" }];

  it("maps variant paths by key", () => {
    expect(formPathOf(["variants", "0", "condition"], "FLAG_MISSING", form, true)).toBe("variants.v1.condition");
    expect(formPathOf(["variants", "0", "steps", "0", "npcAssetId"], "REFERENCE_MISSING", form, true)).toBe("variants.v1.steps.s1.npc");
    expect(formPathOf(["variants", "5", "label"], "rule", form, true)).toBe("variants");
  });

  it("puts a missing outcome of the scene itself at the outcomes, one of another scene at the variant", () => {
    expect(formPathOf(["variants", "0", "condition"], "OUTCOME_MISSING", form, true)).toBe("outcomes");
    expect(formPathOf(["variants", "0", "condition"], "OUTCOME_MISSING", form, false)).toBe("variants.v1.condition");
  });

  it("maps the entry condition, steps and the next storyline", () => {
    expect(formPathOf(["entryCondition"], "FLAG_MISSING", form, true)).toBe("entryCondition");
    expect(formPathOf(["steps", "0", "locationAssetId"], "REFERENCE_ARCHIVED", form, true)).toBe("steps.t1.location");
    expect(formPathOf(["nextStorylineAssetId"], "NEXT_STORYLINE_SELF", form, true)).toBe("nextStorylineAssetId");
  });
});

describe("outcomes the scene's own conditions name", () => {
  it("finds them in any depth, only for the scene itself", () => {
    const condition: StorylineCondition = { type: "ALL", conditions: [named(["a"]), { type: "NOT", condition: named(["b"]) }, named(["c"], "other")] };
    expect(outcomesNamedIn(condition, "scene")).toEqual(["a", "b"]);
    expect(outcomesNamedIn(null, "scene")).toEqual([]);
  });

  it("refuses to drop an outcome a variant or the entry condition names", () => {
    const kept = { ...blankOutcome([]), key: "a", label: "Hilft" };
    const variantForm = { ...blankSectionForm(), name: "Am Tor", outcomes: [kept] };
    variantForm.variants = [{ ...blankVariant([], "Danach"), key: "v1", condition: named(["gone"]) }];
    expect(keysOf(checkSection(variantForm, storyline, "scene"))).toEqual({ outcomes: "OUTCOME_MISSING" });

    const side = { ...sideScene(), outcomes: [kept], entryCondition: named(["gone"]) };
    expect(keysOf(checkSection(side, storyline, "scene"))).toEqual({ outcomes: "OUTCOME_MISSING" });
    expect(keysOf(checkSection({ ...side, entryCondition: named(["a"]) }, storyline, "scene"))).toEqual({});
  });
});

describe("the music of a scene", () => {
  it("sends playlist and ambience only when changed and names refused ones at their field", () => {
    const base = { ...blankSectionForm("SCENE"), name: "Am Tor" };
    expect(changesOf({ ...base, playlistAssetId: "p1", ambienceAssetIds: ["a1"] }, base)).toEqual({ playlistAssetId: "p1", ambienceAssetIds: ["a1"] });
    expect(changesOf(base, base)).toEqual({});
    expect(formPathOf(["ambienceAssetIds", "0"], "SOUND_KIND", base, true)).toBe("ambienceAssetIds");
    expect(formPathOf(["playlistAssetId"], "REFERENCE_ARCHIVED", base, true)).toBe("playlistAssetId");
  });
});
