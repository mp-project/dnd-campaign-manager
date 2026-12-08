import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";

import type { BackgroundDetail } from "@/modules/backgrounds/api";
import { backgroundAssets, useBackgroundFormat } from "@/modules/backgrounds/format";

import { mountWithApp } from "../../helpers/mount";

async function withFormat(): Promise<ReturnType<typeof useBackgroundFormat>> {
  let format: ReturnType<typeof useBackgroundFormat> | undefined;
  await mountWithApp(
    defineComponent({
      setup() {
        format = useBackgroundFormat();
        return () => h("div");
      },
    }),
  );
  return format!;
}

const TOOL = "00000000-0000-4000-8000-000000000001";
const FEAT = "00000000-0000-4000-8000-000000000002";
const BOOK = "00000000-0000-4000-8000-000000000003";
const names: Record<string, string> = { [TOOL]: "Kalligrafiewerkzeug", [FEAT]: "Eingeweihter der Magie", [BOOK]: "Gebetbuch" };
const nameOf = (id: string) => names[id] ?? "(nicht sichtbar)";

type Grant = BackgroundDetail["proficiencyGrants"][number];
type Option = BackgroundDetail["equipmentOptions"][number];
const grant = (part: Partial<Grant>): Grant => ({ key: "g", type: "SKILL", selectionMode: "FIXED", choiceCount: null, displayOrder: 0, options: [], ...part });

describe("background format", () => {
  it("names ability increases, proficiencies and feats as the rules say them", async () => {
    const format = await withFormat();

    expect(format.abilityRule({ mode: "CHOOSE_2024", allowedAbilities: ["int", "wis", "cha"], totalIncrease: 3, maximumPerAbility: 2 })).toBe(
      "+3 verteilt auf Intelligenz, Weisheit und Charisma (höchstens +2 auf eines)",
    );
    expect(format.abilityRule({ mode: "FIXED", increases: [{ ability: "str", amount: 2 }, { ability: "con", amount: 1 }] })).toBe(
      "Stärke +2 und Konstitution +1",
    );
    expect(format.abilityRule({ mode: "NONE" })).toBe("");

    expect(format.proficiency(grant({ options: [{ code: "insight", assetId: null }, { code: "sleight-of-hand", assetId: null }] }), nameOf)).toBe(
      "Motiv erkennen und Fingerfertigkeit",
    );
    expect(format.proficiency(grant({ type: "TOOL", options: [{ code: null, assetId: TOOL }] }), nameOf)).toBe("Kalligrafiewerkzeug");
    expect(format.proficiency(grant({ type: "LANGUAGE", selectionMode: "CHOOSE", choiceCount: 2 }), nameOf)).toBe("2 Sprachen nach Wahl");
    expect(
      format.proficiency(
        grant({ type: "LANGUAGE", selectionMode: "CHOOSE", choiceCount: 1, options: [{ code: "elvish", assetId: null }, { code: "quenya", assetId: null }] }),
        nameOf,
      ),
    ).toBe("1 nach Wahl: Elfisch oder quenya");

    const feat = { key: "f", selectionMode: "FIXED" as const, featAssetId: FEAT, optionFilter: null, displayOrder: 0 };
    expect(format.feat(feat, nameOf)).toBe("Eingeweihter der Magie");
    expect(format.feat({ ...feat, selectionMode: "CHOOSE", featAssetId: null, optionFilter: { categories: ["ORIGIN"], featAssetIds: [] } }, nameOf)).toBe(
      "Ein Talent nach Wahl: Herkunftstalent",
    );
  });

  it("lists an equipment option's items and coins, and every asset a background names", async () => {
    const format = await withFormat();
    const option: Option = {
      code: "a",
      name: "A",
      optionType: "MIXED",
      currency: { GP: 8, SP: 5 },
      displayOrder: 0,
      entries: [
        { key: "tool", itemAssetId: TOOL, quantity: 1, choiceFilter: null },
        { key: "book", itemAssetId: BOOK, quantity: 2, choiceFilter: null },
        { key: "kit", itemAssetId: null, quantity: 1, choiceFilter: { categories: ["ADVENTURING_GEAR"], toolCategories: ["GAMING_SET"], itemAssetIds: [] } },
      ],
    };

    expect(format.equipment(option, nameOf)).toBe(
      "Kalligrafiewerkzeug, 2 × Gebetbuch und ein Gegenstand nach Wahl (Abenteuerausrüstung oder Spielset); dazu 8 GM, 5 SM",
    );
    expect(format.equipment({ ...option, optionType: "CURRENCY", entries: [], currency: { GP: 50 } }, nameOf)).toBe("50 GM");
    expect(
      backgroundAssets({
        proficiencyGrants: [grant({ type: "TOOL", options: [{ code: null, assetId: TOOL }] })],
        featGrants: [{ featAssetId: FEAT, optionFilter: null }],
        featureGrants: [],
        equipmentOptions: [option],
      }),
    ).toEqual([TOOL, FEAT, TOOL, BOOK]);
  });
});
