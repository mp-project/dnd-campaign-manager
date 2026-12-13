import { classStartingEquipment, fitsClassFilter } from "#src/modules/characters/domain/StartingEquipment";

const entry = (overrides: Record<string, unknown>) => ({
  entryType: "FIXED_ITEM",
  itemAssetId: null,
  quantity: 1,
  choiceGroup: null,
  choiceCount: null,
  typedFilter: null,
  ...overrides,
});

const OPTIONS = [
  {
    code: "kit",
    optionType: "MIXED",
    currencyAmount: 5,
    currencyCode: "GP",
    entries: [
      entry({ itemAssetId: "sword", choiceGroup: "weapon" }),
      entry({ entryType: "ITEM_CHOICE", choiceGroup: "weapon", choiceCount: 2, typedFilter: { categories: ["WEAPON"], codes: [] } }),
      entry({ itemAssetId: "pack", quantity: 3 }),
    ],
  },
];

describe("class starting equipment", () => {
  it("gives the fixed items, the alternative taken with its picks and the coins", () => {
    expect(classStartingEquipment(OPTIONS, { optionCode: "kit", alternatives: { weapon: 0 }, picks: {} })).toEqual({
      items: [
        { itemAssetId: "sword", quantity: 1, path: ["entries", 0], filter: null },
        { itemAssetId: "pack", quantity: 3, path: ["entries", 2], filter: null },
      ],
      coins: { GP: 5 },
      issues: [],
    });

    const picked = classStartingEquipment(OPTIONS, { optionCode: "kit", alternatives: { weapon: 1 }, picks: { 1: ["axe", "mace"] } });
    expect(picked.issues).toEqual([]);
    expect(picked.items.map((item) => item.itemAssetId)).toEqual(["axe", "mace", "pack"]);
  });

  it("names what doesn't fit", () => {
    const codes = (choice: Parameters<typeof classStartingEquipment>[1]) => classStartingEquipment(OPTIONS, choice).issues.map((issue) => issue.code);

    expect(codes({ optionCode: "other", alternatives: {}, picks: {} })).toEqual(["EQUIPMENT_OPTION"]);
    expect(codes({ optionCode: "kit", alternatives: {}, picks: {} })).toEqual(["EQUIPMENT_ALTERNATIVE"]);
    expect(codes({ optionCode: "kit", alternatives: { weapon: 2 }, picks: {} })).toContain("EQUIPMENT_ALTERNATIVE");
    expect(codes({ optionCode: "kit", alternatives: { weapon: 1 }, picks: { 1: ["axe"] } })).toEqual(["EQUIPMENT_PICK_COUNT"]);
    // Picks for an alternative not taken, or for a fixed item.
    expect(codes({ optionCode: "kit", alternatives: { weapon: 0 }, picks: { 1: ["axe", "mace"], 2: ["x"] } })).toEqual(["EQUIPMENT_PICK", "EQUIPMENT_PICK"]);
  });

  it("checks a pick against the entry's filter", () => {
    const tool = { tool: true, categories: ["MUSICAL_INSTRUMENT"], codes: [] };
    expect(fitsClassFilter(tool, { category: "TOOL", toolCategory: "MUSICAL_INSTRUMENT", code: "lute" })).toBe(true);
    expect(fitsClassFilter(tool, { category: "TOOL", toolCategory: "GAMING_SET", code: "dice" })).toBe(false);
    expect(fitsClassFilter({ tool: false, categories: [], codes: ["axe"] }, { category: "WEAPON", toolCategory: null, code: "mace" })).toBe(false);
  });
});
