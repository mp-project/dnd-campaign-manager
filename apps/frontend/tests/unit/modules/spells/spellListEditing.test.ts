import { describe, expect, it } from "vitest";

import type { FullSpellList } from "@/modules/spells/api";
import {
  blankSpellListForm,
  checkSpellList,
  createListBodyOf,
  ENTRIES_MAX,
  listChangesOf,
  spellListFormOf,
} from "@/modules/spells/spellListEditing";

const stored = {
  view: "FULL",
  name: "Hexenmeister",
  summary: null,
  status: "DRAFT",
  releasedToPlayers: false,
  rulesetPolicy: "RESTRICTED",
  rulesetIds: ["r"],
  description: "Alt",
  spellIds: ["a", "b"],
} as unknown as FullSpellList;

describe("spell list editing", () => {
  it("creates without empty values", () => {
    const form = { ...blankSpellListForm(), name: "  Druiden ", spellIds: ["a"] };
    expect(createListBodyOf(form)).toEqual({
      name: "Druiden",
      status: "ACTIVE",
      releasedToPlayers: false,
      rulesetPolicy: "NEUTRAL",
      rulesetIds: [],
      spellIds: ["a"],
    });
  });

  it("sends only what changed, an emptied text as null", () => {
    const base = spellListFormOf(stored);
    const form = { ...base, description: " ", spellIds: ["a", "b", "c"] };
    expect(listChangesOf(form, base)).toEqual({ description: null, spellIds: ["a", "b", "c"] });
    expect(listChangesOf(spellListFormOf(stored), base)).toEqual({});
  });

  it("checks name, lengths and the number of spells", () => {
    const issues = checkSpellList({
      ...blankSpellListForm(),
      summary: "x".repeat(501),
      spellIds: Array.from({ length: ENTRIES_MAX + 1 }, (_, index) => String(index)),
    });
    expect(issues.get("name")).toEqual({ key: "nameRequired" });
    expect(issues.get("summary")).toEqual({ key: "tooLong", params: { max: 500 } });
    expect(issues.get("spellIds")).toEqual({ key: "rowsMax", params: { max: ENTRIES_MAX } });
    expect(checkSpellList({ ...blankSpellListForm(), name: "Gut" }).size).toBe(0);
  });
});
