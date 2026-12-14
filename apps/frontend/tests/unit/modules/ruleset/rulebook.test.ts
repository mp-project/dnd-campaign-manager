import { describe, expect, it } from "vitest";

import de from "@/modules/ruleset/locales/de.json";
import { blocksOf, chapterOfEntry, highlightParts, matches, SECTION_IDS } from "@/modules/ruleset/rulebook";
import { CONDITIONS } from "@/core/rules/vocabulary";

describe("rules lookup", () => {
  it("has a text for every section and condition", () => {
    for (const id of Object.values(SECTION_IDS).flat()) {
      expect(de.sections[id as keyof typeof de.sections]?.text, id).toBeTruthy();
    }
    for (const condition of CONDITIONS) expect(de.conditions[condition], condition).toBeTruthy();
  });

  it("finds the chapter of a section or condition", () => {
    expect(chapterOfEntry("concentration")?.slug).toBe("zauber");
    expect(chapterOfEntry("PRONE")?.slug).toBe("zustaende");
    expect(chapterOfEntry("nothing")).toBeNull();
  });

  it("splits a text into paragraphs and lists", () => {
    expect(blocksOf("Erster\nAbsatz\n\n- eins\n- zwei")).toEqual([
      { kind: "paragraph", text: "Erster Absatz" },
      { kind: "list", items: ["eins", "zwei"] },
    ]);
  });

  it("marks matches ignoring case and accents", () => {
    expect(highlightParts("Erschöpfung und erschopft", "ERSCHO")).toEqual([
      { text: "Erschö", hit: true },
      { text: "pfung und ", hit: false },
      { text: "erscho", hit: true },
      { text: "pft", hit: false },
    ]);
    expect(highlightParts("Rast", "")).toEqual([{ text: "Rast", hit: false }]);
    expect(matches("Gelähmt", "gelahm")).toBe(true);
  });
});
