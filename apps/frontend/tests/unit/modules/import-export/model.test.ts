import { describe, expect, it } from "vitest";

import { importFailureKey, importKindKey, importKindOf, importProblems, importRouteName, OFFICIAL_IMPORT, outcomeCounts } from "@/modules/import-export/model";

describe("import kinds", () => {
  it("names the official content the server copies in, without a list to open it from", () => {
    expect(importKindKey(OFFICIAL_IMPORT)).toBe("import-export.kinds.official");
    expect(importKindOf(OFFICIAL_IMPORT)).toBeUndefined();
  });

  it("reads a kind it doesn't know as content", () => {
    expect(importKindKey("somethingNew")).toBe("import-export.kinds.other");
    expect(importKindKey("items")).toBe("import-export.kinds.items");
    expect(importKindKey("classes")).toBe("import-export.kinds.classes");
  });
});

describe("importRouteName", () => {
  it("gives the dataset a drawer of its own beside the one for every kind of a file", () => {
    expect(importRouteName(importKindOf("content") as never)).toBe("campaign-settings-data-import");
    expect(importRouteName(importKindOf("dataset") as never)).toBe("campaign-settings-data-dataset");
    expect(importRouteName(importKindOf("spells") as never)).toBe("campaign-spells-import");
  });
});

describe("outcomeCounts", () => {
  it("counts a dataset's summary, kept and unchanged content as skipped", () => {
    const list = (total: number) => ({ total, entries: [] });
    const dataset = { created: 3, updated: 2, unchanged: 5, kept: list(1), overwritable: 1, failed: list(0), notes: list(0), mediaFiles: 0 };

    expect(outcomeCounts({ result: { entries: [], mediaFiles: 0, dataset } } as never)).toEqual({ CREATED: 3, UPDATED: 2, SKIPPED: 6 });
  });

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

describe("importProblems", () => {
  it("tells entries that didn't come from those that came with notes", () => {
    const entry = (name: string, outcome: string, codes: string[] = []) => ({ name, outcome, issues: codes.map((code) => ({ code, path: "x" })) });
    const result = {
      entries: [
        entry("fine", "CREATED"),
        entry("refused", "FAILED"),
        entry("invalid", "SKIPPED", ["INVALID"]),
        entry("left out", "SKIPPED"),
        entry("noted", "COPIED", ["REFERENCE"]),
      ],
    };
    const { failed, noted } = importProblems({ result } as never);

    expect(failed.map((item) => item.name)).toEqual(["refused", "invalid"]);
    expect(noted.map((item) => item.name)).toEqual(["noted"]);
    expect(importProblems({ result: null })).toEqual({ failed: [], noted: [] });
  });

  it("reads an unknown reason as unexpected", () => {
    expect(importFailureKey("storageFull")).toBe("import-export.import.failure.storageFull");
    expect(importFailureKey("somethingNew")).toBe("import-export.import.failure.unexpected");
  });
});
