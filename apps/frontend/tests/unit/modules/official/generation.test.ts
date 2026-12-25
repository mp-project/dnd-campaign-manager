import { describe, expect, it } from "vitest";

import { groupRows } from "@/modules/official/generation";

describe("groupRows", () => {
  it("groups content by its value, named and sorted by name, leaving out rows without one", () => {
    const rows = [
      { assetId: "a", type: "UNDEAD" },
      { assetId: "b", type: "BEAST" },
      { assetId: "c", type: "UNDEAD" },
      { assetId: "d", type: null },
      { assetId: "a", type: "UNDEAD" },
    ];
    const names: Record<string, string> = { UNDEAD: "Untote", BEAST: "Tiere" };

    expect(groupRows(rows, (row) => row.type, (row) => row.assetId, (key) => names[key] ?? key)).toEqual([
      { key: "BEAST", label: "Tiere", assetIds: ["b"] },
      { key: "UNDEAD", label: "Untote", assetIds: ["a", "c"] },
    ]);
  });
});
