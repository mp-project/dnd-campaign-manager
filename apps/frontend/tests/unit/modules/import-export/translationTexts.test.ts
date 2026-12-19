import { describe, expect, it } from "vitest";

import { textGroupsOf, textNameOf, textsToStore, type TranslatableText } from "@/modules/import-export/translationTexts";

const text = (path: string, pattern: string, within: string[] = []): TranslatableText => ({
  path,
  pattern,
  within,
  kind: "line",
  maxLength: 100,
  original: "Text",
  translation: null,
});

describe("texts of a translation", () => {
  it("names a text by what it is, an unknown one just a text", () => {
    expect(textNameOf({ pattern: "sections.*.title" })).toBe("title");
    expect(textNameOf({ pattern: "effects.*.somethingNew" })).toBe("text");
  });

  it("lists the content's own texts first, then each part with its texts", () => {
    const groups = textGroupsOf([
      text("sections/key:rules/title", "sections.*.title", ["Regeln"]),
      text("title", "title"),
      text("sections/key:rules/text", "sections.*.text", ["Regeln"]),
    ]);

    expect(groups.map((group) => [group.title, group.texts.map(({ path }) => path)])).toEqual([
      ["", ["title"]],
      ["Regeln", ["sections/key:rules/title", "sections/key:rules/text"]],
    ]);
  });

  it("stores only what is filled in", () => {
    expect(textsToStore({ title: " Light ", summary: "  ", description: "" })).toEqual({ title: "Light" });
  });
});
