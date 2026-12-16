import { describe, expect, it } from "vitest";

import { importKindKey, importKindOf, OFFICIAL_IMPORT } from "@/modules/import-export/model";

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
