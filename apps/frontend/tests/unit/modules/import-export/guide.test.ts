import { describe, expect, it } from "vitest";

import guideData from "@/core/api/generated/importGuide.json";
import { guideFields, type ImportGuide, importInstruction, referenceText } from "@/modules/import-export/guide";

const guide = guideData as unknown as ImportGuide;
const t = (key: string, named?: Record<string, unknown>) => (named ? `${key} ${JSON.stringify(named)}` : key);
const kind = (contentType: string) => guide.kinds.find((candidate) => candidate.contentType === contentType)!;

describe("import guide", () => {
  it("lists a kind's fields with the record's own ones, required ones marked and nested ones below", () => {
    const fields = guideFields(kind("locations").schema);
    const byPath = new Map(fields.map((field) => [field.path, field]));

    expect(byPath.get("id")).toMatchObject({ required: true, depth: 0 });
    expect(byPath.get("asset.title")).toMatchObject({ required: true, depth: 1 });
    expect(byPath.get("type")?.values).toContain("CITY");
    expect(byPath.get("parentId")?.type).toContain("id");
    expect(byPath.get("connections[].targetId")).toMatchObject({ depth: 1, required: true });
    expect(byPath.has("name")).toBe(false);
  });

  it("merges the alternatives of a union: a field only some categories have is not required", () => {
    const byPath = new Map(guideFields(kind("items").schema).map((field) => [field.path, field]));

    expect(byPath.get("category")?.values).toEqual(expect.arrayContaining(["WEAPON", "MAGIC_ITEM"]));
    expect(byPath.get("magicItemType")?.required).toBe(false);
  });

  it("names where a referenced entry stands: the same kind, other files, or only existing content", () => {
    const quests = kind("quests");
    const giver = quests.references.find((reference) => reference.path === "giverAssetId")!;

    expect(referenceText(guide, giver, t as never)).toContain("files.npcs");
    expect(referenceText(guide, { path: "x", names: "ASSET", types: ["SOUND"] }, t as never)).toContain("referenceExisting");
    expect(referenceText(guide, { path: "parentId", names: "ROW", types: ["LOCATION"] }, t as never)).toBe("import-export.guide.ai.referenceRow");
  });

  it("writes an instruction with the format, the edition and every kind's schema and example", () => {
    const text = importInstruction({ guide, kinds: guide.kinds, kindName: (type) => type, edition: 2024, language: "Deutsch", t: t as never });

    expect(text).toContain('"format": "questaria.campaign-export"');
    expect(text).toContain('import-export.guide.ai.rules.edition {"edition":2024}');
    expect(text).toContain("import-export.guide.ai.rules.referencesSeveral");
    expect(text).toContain("import-export.guide.ai.rules.media");
    expect(text).not.toContain("mediaId");
    for (const candidate of guide.kinds) expect(text).toContain(`(\`files.${candidate.contentType}\`)`);
    expect(importInstruction({ guide, kinds: [kind("npcs")], kindName: (type) => type, edition: null, language: "English", t: t as never })).toContain(
      "import-export.guide.ai.rules.editionAsk",
    );
  });
});
