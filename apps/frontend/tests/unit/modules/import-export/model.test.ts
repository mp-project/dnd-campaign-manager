import { describe, expect, it } from "vitest";

import { importKindKey, importKindOf, OFFICIAL_IMPORT, outcomeCounts } from "@/modules/import-export/model";

describe("import kinds", () => {
  it("names the official content the server copies in, without a list to open it from", () => {
    expect(importKindKey(OFFICIAL_IMPORT)).toBe("import-export.kinds.official");
    expect(importKindOf(OFFICIAL_IMPORT)).toBeUndefined();
  });

  it("reads a kind it doesn't know as content", () => {
    expect(importKindKey("somethingNew")).toBe("import-export.kinds.other");
    expect(importKindKey("items")).toBe("import-export.kinds.items");
  });
});

describe("outcomeCounts", () => {
  it("counts entries by outcome", () => {
    const result = { entries: [{ outcome: "CREATED" }, { outcome: "SKIPPED" }, { outcome: "CREATED" }], files: [] };
    expect(outcomeCounts({ result } as never)).toEqual({ CREATED: 2, SKIPPED: 1 });
  });

  it("falls back to the counts per file of an import built like a whole campaign", () => {
    const result = {
      entries: [],
      files: [
        { file: "spells", written: 1, skipped: 0, failed: 0 },
        { file: "monsters", written: 2, skipped: 1, failed: 1 },
      ],
    };
    expect(outcomeCounts({ result } as never)).toEqual({ CREATED: 3, SKIPPED: 1, FAILED: 1 });
  });
});
