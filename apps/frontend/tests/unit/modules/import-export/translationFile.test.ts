import { describe, expect, it } from "vitest";

import type { ContentTranslation, ImportedTranslation } from "@/modules/import-export/api";
import { batchesOf, entryFor, parseTranslationFile, translationFileOf } from "@/modules/import-export/translationFile";

const ID = "d0000000-0000-4000-8000-000000000001";
const OTHER_ID = "d0000000-0000-4000-8000-000000000002";

const text = (path: string, original: string, translation: string | null) => ({
  path,
  pattern: path,
  within: [],
  kind: "line" as const,
  maxLength: 100,
  original,
  translation,
});

const content: ContentTranslation & { originAssetId: string | null } = {
  assetId: ID,
  originAssetId: OTHER_ID,
  assetType: "LOCATION",
  originalLanguage: "de",
  language: "en",
  version: null,
  texts: [text("title", "Turm", "Tower"), text("description", "Alt", null)],
};

const entry = (overrides: Partial<ImportedTranslation> = {}): ImportedTranslation => ({
  assetId: ID,
  originAssetId: null,
  assetType: "LOCATION",
  title: "Turm",
  texts: [{ path: "title", original: "Turm", translation: "Tower" }],
  ...overrides,
});

const fileWith = (entries: unknown, rest: object = {}) =>
  JSON.stringify({ format: "questaria.translations", formatVersion: 1, language: "en", entries, ...rest });

describe("translation file", () => {
  it("holds originals beside their translation and reads back what is filled in", () => {
    const file = translationFileOf([content], { language: "en", instructions: "Bitte", onlyMissing: false });

    expect(file.entries[0]?.texts).toEqual([
      { path: "title", original: "Turm", translation: "Tower" },
      { path: "description", original: "Alt", translation: "" },
    ]);
    expect(parseTranslationFile(JSON.stringify(file))).toEqual({
      language: "en",
      entries: [entry({ originAssetId: OTHER_ID })],
      unreadable: 0,
    });
  });

  it("leaves out translated texts and finished content when asked, keeping the title to find it by", () => {
    const done = { ...content, texts: [text("title", "Tor", "Gate")] };
    const file = translationFileOf([content, done], { language: "en", instructions: "", onlyMissing: true });

    expect(file.entries.map((exported) => [exported.title, exported.texts.map(({ path }) => path)])).toEqual([["Turm", ["description"]]]);
  });

  it("reads a file an AI answered as a Markdown code block", () => {
    expect(parseTranslationFile(`\`\`\`json\n${fileWith([entry()])}\n\`\`\`\n`)).toMatchObject({ entries: [entry()] });
  });

  it("says what is wrong with a file and counts entries it can't read", () => {
    expect(parseTranslationFile("nothing")).toBe("format");
    expect(parseTranslationFile(fileWith([], { format: "other" }))).toBe("format");
    expect(parseTranslationFile(fileWith([], { language: "xx" }))).toBe("language");
    expect(parseTranslationFile(fileWith([entry({ texts: [{ path: "title", original: null, translation: "  " }] })]))).toBe("empty");
    expect(parseTranslationFile(fileWith([entry(), { ...entry(), assetType: "toString" }, null]))).toMatchObject({ unreadable: 2 });
    expect(parseTranslationFile(fileWith([{ ...entry(), assetId: "made up" }]))).toMatchObject({ entries: [{ assetId: null }] });
  });

  it("finds the entry meant for one piece of content", () => {
    const asset = { id: ID, assetType: "LOCATION" as const, title: "Turm" };
    const foreign = entry({ assetId: OTHER_ID, title: "Anderer" });

    expect(entryFor([foreign, entry()], asset)?.title).toBe("Turm");
    expect(entryFor([foreign], asset)).toMatchObject({ assetId: ID, title: "Anderer" });
    expect(entryFor([foreign, entry({ assetId: null, title: "Dritter" })], asset)).toBeNull();
    expect(entryFor([entry({ assetType: "NPC" })], asset)).toBeNull();
  });

  it("splits entries by number and by size", () => {
    expect(batchesOf(Array.from({ length: 60 }, () => entry())).map((batch) => batch.length)).toEqual([25, 25, 10]);
    const long = entry({ texts: [{ path: "description", original: null, translation: "x".repeat(1_500_000) }] });
    expect(batchesOf([long, long]).map((batch) => batch.length)).toEqual([1, 1]);
  });
});
