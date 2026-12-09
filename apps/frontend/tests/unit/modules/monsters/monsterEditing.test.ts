import { describe, expect, it } from "vitest";

import type { ContentShare } from "@/modules/content-shares/api";
import type { FullMonster } from "@/modules/monsters/api";
import { blankMonsterForm, changesOf, checkMonster, createBodyOf, monsterFormOf, sectionOfPath } from "@/modules/monsters/monsterEditing";
import { blankStatBlockForm, statBlockValuesOf } from "@/modules/actors/statBlockEditing";

const SWORD = "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const RING = "4f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

const stored = {
  view: "FULL",
  id: "5f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  assetId: "6f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  version: 3,
  assetVersion: 2,
  name: "Höhlenbär",
  summary: null,
  status: "ACTIVE",
  epithet: null,
  challengeRating: "2",
  experiencePoints: null,
  experience: 450,
  habitats: ["FOREST"],
  knowledge: "KNOWN",
  revealedSections: [],
  description: "",
  gmNotes: null,
  loot: { items: [{ itemAssetId: SWORD, quantity: "1", chance: 25 }], coins: [{ currency: "GP", amount: "2d6" }] },
  statBlock: { ...statBlockValuesOf(blankStatBlockForm()), version: 4, derived: {} },
} as unknown as FullMonster;

describe("monster editing", () => {
  it("fills the form from the monster, its stat block and its share", () => {
    const share = { audience: "ALL_PLAYERS", recipientMemberIds: [] } as unknown as ContentShare;
    const form = monsterFormOf(stored, share);
    expect(form).toMatchObject({ audience: "ALL_PLAYERS", challengeRating: "2", experiencePoints: "", knowledge: "KNOWN" });
    expect(form.loot.items).toEqual([{ key: "loot-1", itemAssetId: SWORD, quantity: "1", chance: "25" }]);
    expect(form.loot.coins.GP).toBe("2d6");
    expect(form.speeds.WALK.feet).toBe("30");
  });

  it("starts a new monster for the game master only", () => {
    expect(blankMonsterForm()).toMatchObject({ audience: "GM", status: "ACTIVE", knowledge: "APPEARANCE", challengeRating: "1" });
  });

  it("creates with the whole stat block and leaves empty values out", () => {
    const form = blankMonsterForm();
    form.name = " Goblin ";
    form.loot.coins.CP = "3W6";
    const body = createBodyOf(form);
    expect(body).toMatchObject({ name: "Goblin", loot: { items: [], coins: [{ currency: "CP", amount: "3d6" }] } });
    expect(body).not.toHaveProperty("epithet");
    expect(body.statBlock).toEqual(statBlockValuesOf(form));
  });

  it("sends only what changed: the monster's fields and the stat block's parts", () => {
    const base = monsterFormOf(stored, null);
    const form = monsterFormOf(stored, null);
    expect(changesOf(form, base)).toEqual({ fields: {}, statBlock: {} });

    form.experiencePoints = "500";
    form.loot.items.push({ key: "loot-2", itemAssetId: RING, quantity: "1d4", chance: "" });
    form.abilities.str.score = "18";
    const changes = changesOf(form, base);
    expect(changes.fields).toEqual({
      experiencePoints: 500,
      loot: {
        items: [
          { itemAssetId: SWORD, quantity: "1", chance: 25 },
          { itemAssetId: RING, quantity: "1d4", chance: 100 },
        ],
        coins: [{ currency: "GP", amount: "2d6" }],
      },
    });
    expect(Object.keys(changes.statBlock)).toEqual(["abilities"]);
  });

  it("checks loot and stat block at their fields", () => {
    const form = monsterFormOf(stored, null);
    form.name = "";
    form.loot.items.push({ key: "loot-2", itemAssetId: SWORD, quantity: "viele", chance: "0" });
    form.loot.coins.SP = "zehn";
    form.combat.armorClass = "99";
    form.audience = "SELECTED_PLAYERS";

    const issues = checkMonster(form);
    expect(issues.get("name")).toMatchObject({ key: "nameRequired", namespace: "monsters" });
    expect(issues.get("loot.loot-2.item")?.key).toBe("itemTwice");
    expect(issues.get("loot.loot-2.quantity")?.key).toBe("quantity");
    expect(issues.get("loot.loot-2.chance")?.key).toBe("chance");
    expect(issues.get("loot.coins.SP")?.key).toBe("quantity");
    expect(issues.get("recipientMemberIds")?.key).toBe("recipientsRequired");
    expect(issues.get("combat.armorClass")).toMatchObject({ key: "range", namespace: "actors" });
  });

  it("finds the section of a field", () => {
    expect(["name", "recipientMemberIds", "abilities.str.score", "senses.DARKVISION", "traits.bite.name", "loot.coins.GP", "gmNotes"].map(sectionOfPath)).toEqual([
      "basics",
      "visibility",
      "statBlock",
      "details",
      "traits",
      "loot",
      "texts",
    ]);
  });
});
