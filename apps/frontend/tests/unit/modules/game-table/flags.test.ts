import { describe, expect, it } from "vitest";

import { flagsOf } from "@/modules/game-table/book/flagGroups";
import type { TableReference } from "@/modules/game-table/references";

const reference = (assetId: string, assetType: string) => ({ assetId, assetType }) as TableReference;

describe("flags of the book", () => {
  it("puts contents of a kind behind one flag, kinds in the order they appear", () => {
    const flags = flagsOf([reference("a", "NPC"), reference("q", "QUEST"), reference("b", "NPC")]);
    expect(flags.map(({ assetType, entries }) => [assetType, entries.map((entry) => entry.assetId)])).toEqual([
      ["NPC", ["a", "b"]],
      ["QUEST", ["q"]],
    ]);
  });
});
