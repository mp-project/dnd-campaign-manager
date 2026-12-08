import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";

import type { PrerequisiteNode } from "@/modules/feats/api";
import { prerequisiteAssets, useFeatFormat } from "@/modules/feats/format";

import { mountWithApp } from "../../helpers/mount";

async function withFormat(): Promise<ReturnType<typeof useFeatFormat>> {
  let format: ReturnType<typeof useFeatFormat> | undefined;
  await mountWithApp(
    defineComponent({
      setup() {
        format = useFeatFormat();
        return () => h("div");
      },
    }),
  );
  return format!;
}

const FIGHTER = "00000000-0000-4000-8000-000000000001";
const ELF = "00000000-0000-4000-8000-000000000002";

const tree = {
  type: "ALL",
  children: [
    { type: "ABILITY_MIN", ability: "str", minimum: 13 },
    {
      type: "ANY",
      children: [
        { type: "CLASS", assetId: FIGHTER, minimumLevel: 4 },
        { type: "SPECIES", assetId: ELF },
        { type: "FEAT", assetId: null },
      ],
    },
    { type: "PROFICIENCY", proficiency: "armor.heavy" },
    { type: "NOT", child: { type: "SPELLCASTING" } },
  ],
} as PrerequisiteNode;

describe("feat format", () => {
  it("writes a prerequisite tree as one sentence with brackets for nested groups", async () => {
    const format = await withFormat();
    const names: Record<string, string> = { [FIGHTER]: "Kämpfer", [ELF]: "Elf" };

    expect(format.prerequisite(tree, (id) => names[id] ?? "?")).toBe(
      "Stärke mindestens 13 und (Kämpfer ab Stufe 4 oder Spezies Elf oder Talent nicht verfügbarer Inhalt) und Übung mit schwerer Rüstung und nicht: Fähigkeit, Zauber zu wirken",
    );
  });

  it("names how often a feat may be taken", async () => {
    const format = await withFormat();

    expect(format.repeatability({ mode: "ONCE", maximumOccurrences: null })).toBe("Einmalig");
    expect(format.repeatability({ mode: "LIMITED", maximumOccurrences: 3 })).toBe("Bis zu 3-mal");
    expect(format.repeatability({ mode: "DISTINCT_BY_CHOICE", maximumOccurrences: null })).toBe("Mehrfach mit anderer Wahl");
  });

  it("collects the readable assets a tree names", () => {
    expect(prerequisiteAssets(tree)).toEqual([FIGHTER, ELF]);
    expect(prerequisiteAssets(null)).toEqual([]);
  });
});
