import { describe, expect, it } from "vitest";

import type { Storyline } from "@/modules/storylines/api";
import { blankOutcome, blankSectionForm, checkSection } from "@/modules/storylines/sectionEditing";

const keysOf = (issues: Map<string, { key: string }>) => Object.fromEntries([...issues].map(([path, issue]) => [path, issue.key]));
const storyline = (structure: "LINEAR" | "BRANCHING", connections: { fromSectionId: string; toSectionId: string }[] = []) =>
  ({
    structure,
    sections: [],
    connections: connections.map((connection, index) => ({ key: `w${index}`, outcomeKeys: [], ...connection })),
  }) as unknown as Storyline;

describe("side scenes in the scene editor", () => {
  it("refuses a side scene a way leads to or from", () => {
    const form = { ...blankSectionForm("SIDE"), name: "Im Hafen" };
    expect(keysOf(checkSection(form, storyline("BRANCHING", [{ fromSectionId: "a", toSectionId: "side" }]), "side"))).toEqual({
      kind: "CONNECTION_SIDE",
    });
    expect(keysOf(checkSection(form, storyline("BRANCHING", [{ fromSectionId: "side", toSectionId: "a" }]), "side"))).toEqual({
      kind: "CONNECTION_SIDE",
    });
    expect(keysOf(checkSection(form, storyline("BRANCHING", [{ fromSectionId: "a", toSectionId: "b" }]), "side"))).toEqual({});
  });

  it("lets a side scene of a linear storyline have several outcomes", () => {
    const form = { ...blankSectionForm("SIDE"), name: "Im Hafen" };
    const first = { ...blankOutcome([]), label: "Hilft" };
    form.outcomes = [first, { ...blankOutcome([first]), label: "Lehnt ab" }];
    expect(keysOf(checkSection(form, storyline("LINEAR"), "side"))).toEqual({});
    expect(keysOf(checkSection({ ...form, kind: "SCENE" }, storyline("LINEAR"), "side"))).toEqual({ outcomes: "LINEAR_OUTCOMES" });
  });

  it("starts without entry condition and not repeatable", () => {
    const form = blankSectionForm("SIDE");
    expect([form.entryCondition, form.repeatable, form.nextStorylineAssetId]).toEqual([null, false, null]);
  });
});
