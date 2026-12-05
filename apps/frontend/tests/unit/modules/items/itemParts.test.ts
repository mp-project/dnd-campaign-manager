import { describe, expect, it } from "vitest";

import type { FullItem } from "@/modules/items/api";
import { blankEffect, blankParts, checkParts, partsOf, partValuesOf } from "@/modules/items/itemParts";

const constant = (value: number) => ({ type: "CONST" as const, value });
const FEATURE = "11111111-1111-4111-8111-111111111111";
const SPELL = "22222222-2222-4222-8222-222222222222";

/** The parts of a stored item, as the API answers them; the rest of the item doesn't matter here. */
const stored = {
  effects: [
    { key: "guard", label: null, activation: "EQUIPPED", chargeCost: 0, condition: null, payload: { type: "MODIFIER", stat: "ac", amount: constant(1) }, displayOrder: 0 },
    { key: "drink", label: "Trinken", activation: "ON_USE", chargeCost: 1, condition: null, payload: { type: "HEAL", dice: { count: constant(2), faces: 4 }, amount: constant(2) }, displayOrder: 1 },
    { key: "sight", label: null, activation: "ATTUNED", chargeCost: 0, condition: null, payload: { type: "GRANT", grantType: "SENSE", value: "DARKVISION:60" }, displayOrder: 2 },
    // A formula the templates can't show: kept as it is.
    { key: "scaled", label: null, activation: "EQUIPPED", chargeCost: 0, condition: null, payload: { type: "MODIFIER", stat: "ac", amount: { type: "VAR", key: "proficiencyBonus" } }, displayOrder: 3 },
  ],
  featureGrants: [
    {
      key: "aura",
      featureAssetId: FEATURE,
      operation: "GRANT",
      targetFeatureAssetId: null,
      activation: "ATTUNED",
      displayOrder: 0,
      bindings: [
        { parameterKey: "bonus", bindingSource: "STATIC", staticValue: 2, contextKey: null },
        { parameterKey: "level", bindingSource: "CONTEXT", staticValue: null, contextKey: "level.character" },
      ],
    },
  ],
  spells: [{ key: "fire", spellAssetId: SPELL, chargeCost: 2, castAtLevel: 3, saveDc: null, attackBonus: null, activation: "EQUIPPED", displayOrder: 0 }],
  recharge: { timing: "DAWN", regain: { type: "DICE", count: 1, faces: 6, bonus: 4 }, note: null },
  sentience: null,
} as unknown as FullItem;

describe("item parts", () => {
  it("gives back what was stored when nothing changed, formulas included", () => {
    const values = partValuesOf(partsOf(stored), { magical: true, charged: true });

    expect(values.effects).toEqual(stored.effects);
    expect(values.featureGrants).toEqual(stored.featureGrants);
    expect(values.spells).toEqual(stored.spells);
    expect(values.recharge).toEqual(stored.recharge);
    expect(values.sentience).toBeNull();
  });

  it("drops the recharge without charges and the mind of an item that isn't magical", () => {
    const parts = partsOf(stored);
    parts.sentience = { ...parts.sentience, enabled: true, communication: "Telepathie", senses: "Hören" };

    const values = partValuesOf(parts, { magical: false, charged: false });
    expect(values.recharge).toBeNull();
    expect(values.sentience).toBeNull();
  });

  it("builds payloads from the templates", () => {
    const parts = blankParts();
    parts.effects = [
      { ...blankEffect("strike", "DAMAGE"), diceCount: "1", diceFaces: "6", damageType: "FIRE" },
      { ...blankEffect("resist", "GRANT"), grantType: "RESISTANCE", grantValue: "COLD" },
    ];

    expect(partValuesOf(parts, { magical: true, charged: false }).effects.map((effect) => effect.payload)).toEqual([
      { type: "DAMAGE", damageType: "FIRE", dice: { count: constant(1), faces: 6 } },
      { type: "GRANT", grantType: "RESISTANCE", value: "COLD" },
    ]);
  });

  it("checks the API's rules at the rows' fields", () => {
    const parts = blankParts();
    parts.effects = [
      { ...blankEffect("worn", "MODIFIER"), activation: "ATTUNED", amount: "x" },
      { ...blankEffect("drink", "HEAL"), diceCount: "", chargeCost: "1" },
    ];
    parts.featureGrants = [
      { key: "up", featureAssetId: FEATURE, operation: "UPGRADE", targetFeatureAssetId: FEATURE, activation: "EQUIPPED", bindings: [] },
    ];
    parts.spells = [{ key: "cast", spellAssetId: null, chargeCost: "0", castAtLevel: "10", saveDc: "", attackBonus: "", activation: "EQUIPPED" }];

    const issues = Object.fromEntries(
      [...checkParts(parts, { attunable: false, chargesMaximum: null, magical: true })].map(([path, issue]) => [path, issue.key]),
    );

    expect(issues).toEqual({
      "effects.0.activation": "attunedOnly",
      "effects.0.amount": "range",
      "effects.1.chargeCost": "noCharges",
      "effects.1.diceCount": "rollNeeded",
      "featureGrants.0.targetFeatureAssetId": "selfTarget",
      "spells.0.spellAssetId": "required",
      "spells.0.castAtLevel": "range",
    });
  });
});
