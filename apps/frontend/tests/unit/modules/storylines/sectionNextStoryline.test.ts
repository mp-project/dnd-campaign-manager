import { describe, expect, it } from "vitest";

import type { Storyline } from "@/modules/storylines/api";
import { blankSectionForm, checkSection, sectionSectionOf } from "@/modules/storylines/sectionEditing";

const keysOf = (issues: Map<string, { key: string }>) => Object.fromEntries([...issues].map(([path, issue]) => [path, issue.key]));
const storyline = { assetId: "own", structure: "BRANCHING", sections: [], connections: [] } as unknown as Storyline;

describe("the storyline an end leads into", () => {
  it("refuses the end's own storyline", () => {
    const form = { ...blankSectionForm("END"), name: "Der Pakt", endKind: "OPEN" as const, nextStorylineAssetId: "own" };
    expect(keysOf(checkSection(form, storyline, "end"))).toEqual({ nextStorylineAssetId: "NEXT_STORYLINE_SELF" });
    expect(keysOf(checkSection({ ...form, nextStorylineAssetId: "other" }, storyline, "end"))).toEqual({});
  });

  it("is only checked for ends", () => {
    const form = { ...blankSectionForm("SCENE"), name: "Am Tor", nextStorylineAssetId: "own" };
    expect(keysOf(checkSection(form, storyline, "scene"))).toEqual({});
  });

  it("sits in the basics with the kind", () => {
    expect(sectionSectionOf("nextStorylineAssetId")).toBe("basics");
  });
});
