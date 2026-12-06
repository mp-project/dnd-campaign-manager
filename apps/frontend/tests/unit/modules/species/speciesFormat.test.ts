import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";

import { speciesAssets, useSpeciesFormat } from "@/modules/species/format";

import { mountWithApp } from "../../helpers/mount";

async function withFormat(): Promise<ReturnType<typeof useSpeciesFormat>> {
  let format: ReturnType<typeof useSpeciesFormat> | undefined;
  await mountWithApp(
    defineComponent({
      setup() {
        format = useSpeciesFormat();
        return () => h("div");
      },
    }),
  );
  return format!;
}

describe("species format", () => {
  it("names sizes with the default first, speed and other movement", async () => {
    const format = await withFormat();

    expect(
      format.sizes([
        { size: "SMALL", isDefault: false, displayOrder: 0 },
        { size: "MEDIUM", isDefault: true, displayOrder: 1 },
      ]),
    ).toBe("Mittelgroß oder Klein");
    const modes = [
      { mode: "WALK" as const, distanceFeet: 30, isBase: true },
      { mode: "CLIMB" as const, distanceFeet: null, isBase: false },
      { mode: "SWIM" as const, distanceFeet: 20, isBase: false },
    ];
    expect(format.speed(modes)).toBe("30 Fuß");
    expect(format.otherMovement(modes)).toBe("Klettern wie Gehen und Schwimmen 20 Fuß");
    expect(format.creatureType("FEY")).toBe("Feenwesen");
    expect(format.creatureType("SHAPESHIFTER")).toBe("SHAPESHIFTER");
  });

  it("says age, group choices and levels as sentences", async () => {
    const format = await withFormat();

    expect(format.age({ adulthoodAge: 100, typicalLifespan: 750, maximumLifespan: null, notes: null })).toBe(
      "erwachsen mit 100 Jahren und lebt etwa 750 Jahre",
    );
    expect(format.groupChoice({ minimumSelections: 1, maximumSelections: 1, required: true })).toBe("Wähle eine.");
    expect(format.groupChoice({ minimumSelections: 0, maximumSelections: 2, required: false })).toBe("Wähle bis zu 2.");
    expect(format.groupChoice({ minimumSelections: 1, maximumSelections: 2, required: true })).toBe("Wähle 1 bis 2.");
    expect(format.level(1)).toBe("");
    expect(format.level(3)).toBe("ab Stufe 3");
  });

  it("collects the features of a species and its variants", () => {
    expect(
      speciesAssets({ featureGrants: [{ featureAssetId: "a", targetFeatureAssetId: null }] }, [
        { featureGrants: [{ featureAssetId: "b", targetFeatureAssetId: "a" }] },
      ]),
    ).toEqual(["a", "b", "a"]);
  });
});
