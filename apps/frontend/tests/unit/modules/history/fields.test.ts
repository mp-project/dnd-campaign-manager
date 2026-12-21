import { describe, expect, it } from "vitest";

import { historyFieldKey } from "@/modules/history/fields";
import de from "@/modules/history/locales/de.json";
import en from "@/modules/history/locales/en.json";

/** The message under a key of the history namespace (`history.fields.kind` → `fields.kind`). */
const messageAt = (messages: unknown, key: string) =>
  key
    .split(".")
    .slice(1)
    .reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], messages);

const STORYLINE_FIELDS = [
  "structure",
  "acts",
  "routes",
  "connections",
  "kind",
  "endKind",
  "actKey",
  "outcomes",
  "steps",
  "readAloud",
  "epilogue",
  "variants",
  "entryCondition",
  "nextStorylineAssetId",
  "archivedWithStoryline",
  "effects",
  "repeatable",
];

describe("field names in the history", () => {
  it("names a scene's effects and repeatability in the storylines' words", () => {
    expect(historyFieldKey("storylineSection", "effects")).toBe("history.fields.storylineSection.effects");
    expect(historyFieldKey("storylineSection", "repeatable")).toBe("history.fields.storylineSection.repeatable");
    expect(historyFieldKey("feature", "effects")).toBe("history.fields.effects");
    expect(historyFieldKey("quest", "repeatable")).toBe("history.fields.repeatable");
  });

  it("names the fields of storylines and scenes in every language", () => {
    for (const field of STORYLINE_FIELDS) {
      const key = historyFieldKey("storylineSection", field);
      expect(key).not.toBe("history.fields.other");
      expect(typeof messageAt(de, key)).toBe("string");
      expect(typeof messageAt(en, key)).toBe("string");
    }
  });

  it("leaves fields it doesn't name to the general word", () => {
    expect(historyFieldKey("storylineSection", "sortKey")).toBe("history.fields.other");
  });
});
