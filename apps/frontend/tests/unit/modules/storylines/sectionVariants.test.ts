import { describe, expect, it } from "vitest";

import { blankSectionForm, blankStep, blankVariant, checkSection } from "@/modules/storylines/sectionEditing";

const keysOf = (issues: Map<string, { key: string }>) => Object.fromEntries([...issues].map(([path, issue]) => [path, issue.key]));

describe("scene variants", () => {
  it("starts a variant like the scene, with a free key", () => {
    const first = blankVariant([], "Variante 1");
    expect(first).toEqual({ key: "variant_1", label: "Variante 1", condition: null, readAloud: null, description: null, gmNotes: null, steps: null });
    expect(blankVariant([first], "Variante 2").key).toBe("variant_2");
  });

  it("needs a name and checks the variant's own texts and steps at their fields", () => {
    const form = { ...blankSectionForm(), name: "Am Tor" };
    form.variants = [
      { ...blankVariant([], " "), key: "v1" },
      { ...blankVariant([], "Mit Wache"), key: "v2", gmNotes: "x".repeat(20_001), steps: [{ ...blankStep([]), key: "s1", duration: "0" }] },
      { ...blankVariant([], "Wie die Szene"), key: "v3" },
    ];
    expect(keysOf(checkSection(form, null, null))).toEqual({
      "variants.v1.label": "required",
      "variants.v2.gmNotes": "tooLong",
      "variants.v2.steps.s1.title": "required",
      "variants.v2.steps.s1.duration": "range",
    });
  });

  it("takes at most ten variants", () => {
    const form = { ...blankSectionForm(), name: "Am Tor" };
    form.variants = Array.from({ length: 11 }, (_, index) => ({ ...blankVariant([], `V${index}`), key: `v${index}` }));
    expect(keysOf(checkSection(form, null, null))).toEqual({ variants: "tooMany" });
  });
});
