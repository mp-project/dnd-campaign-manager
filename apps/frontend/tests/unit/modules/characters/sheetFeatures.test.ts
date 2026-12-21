import { describe, expect, it } from "vitest";

import { sheetFeatures } from "@/modules/characters/sheetFeatures";

const granted = (featureAssetId: string, over: object = {}) => ({
  featureAssetId,
  source: "CLASS",
  sourceAssetId: "barbarian",
  grantKey: featureAssetId,
  level: 1,
  status: "APPLIED",
  ...over,
});

describe("sheetFeatures", () => {
  it("parts what is used from what always applies, the class first", () => {
    const character = {
      computed: {
        features: [
          granted("darkvision", { source: "SPECIES" }),
          granted("danger", { level: 2 }),
          granted("defense"),
          granted("rage"),
          granted("reckless"),
          granted("replaced", { status: "REPLACED" }),
        ],
      },
      state: { resources: [{ id: "rage:uses", max: 3, spent: 1 }] },
    } as never;
    const listed = [
      { assetId: "reckless", featureType: "ACTIVE" },
      { assetId: "defense", featureType: "PASSIVE" },
    ] as never;
    const { active, passive } = sheetFeatures(character, listed);

    expect(active.map((row) => row.assetId)).toEqual(["rage", "reckless"]);
    expect(active[0]?.resources).toHaveLength(1);
    expect(passive.map((row) => row.assetId)).toEqual(["defense", "danger", "darkvision"]);
  });
});
