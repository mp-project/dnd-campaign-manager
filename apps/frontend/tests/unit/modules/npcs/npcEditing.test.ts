import { describe, expect, it } from "vitest";

import type { ContentShare } from "@/modules/content-shares/api";
import type { FullNpc } from "@/modules/npcs/api";
import { aroundName, NAME_MARK } from "@/core/i18n/nameInSentence";
import { blankStatBlockForm, statBlockValuesOf } from "@/modules/actors/statBlockEditing";
import { blankNpcForm, changesOf, checkNpc, createBodyOf, npcFormOf, statBlockSectionOf } from "@/modules/npcs/npcEditing";

const ELF = "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const GATE = "4f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

const stored = {
  view: "FULL",
  id: "5f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  assetId: "6f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  version: 3,
  assetVersion: 2,
  name: "Rovan",
  summary: null,
  status: "ACTIVE",
  role: "AUTHORITY",
  roleLabel: "Hauptmann",
  attitude: "SUSPICIOUS",
  lifeStatus: "ALIVE",
  speciesAssetId: ELF,
  speciesText: null,
  locationAssetId: GATE,
  epithet: null,
  appearance: "Grauer Bart",
  voice: null,
  description: "",
  gmNotes: null,
  secret: "Schuldet dem Rat Geld",
  secretRevealedAt: null,
  level: null,
  statBlock: null,
  relationships: [],
} as unknown as FullNpc;

describe("person editing", () => {
  it("fills the form from the person and its share", () => {
    const share = { audience: "ALL_PLAYERS", recipientMemberIds: [] } as unknown as ContentShare;
    expect(npcFormOf(stored, share)).toMatchObject({
      audience: "ALL_PLAYERS",
      speciesSource: "COMPENDIUM",
      speciesAssetId: ELF,
      locationAssetId: GATE,
      roleLabel: "Hauptmann",
      secretRevealed: false,
    });
    expect(npcFormOf({ ...stored, speciesAssetId: null, speciesText: "Halbriese" } as FullNpc, null)).toMatchObject({
      audience: "GM",
      speciesSource: "TEXT",
    });
  });

  it("sends only what changed; switching to free text empties the species content", () => {
    const base = npcFormOf(stored, null);
    expect(changesOf({ ...base, attitude: "FRIENDLY" }, base, null)).toEqual({ attitude: "FRIENDLY" });
    expect(changesOf({ ...base, speciesSource: "TEXT", speciesText: " Halbriese " }, base, null)).toEqual({
      speciesAssetId: null,
      speciesText: "Halbriese",
    });
    expect(changesOf({ ...base, locationAssetId: "", roleLabel: "  " }, base, null)).toEqual({ locationAssetId: null, roleLabel: null });
  });

  it("reveals a secret only while there is one", () => {
    const base = npcFormOf(stored, null);
    expect(changesOf({ ...base, secretRevealed: true }, base, null)).toEqual({ secretRevealed: true });
    expect(changesOf({ ...base, secret: "", secretRevealed: true }, base, null)).toEqual({ secret: null });
  });

  it("creates without empty values and without a reveal", () => {
    expect(createBodyOf({ ...blankNpcForm(), name: " Mara ", speciesSource: "TEXT", speciesText: "Halbelfe", secretRevealed: true })).toEqual({
      name: "Mara",
      role: "NEUTRAL",
      status: "ACTIVE",
      attitude: "NEUTRAL",
      lifeStatus: "ALIVE",
      speciesText: "Halbelfe",
      description: "",
    });
  });

  it("mirrors the API's limits at the fields", () => {
    const issues = checkNpc({
      ...blankNpcForm(),
      roleLabel: "x".repeat(81),
      speciesSource: "TEXT",
      speciesText: "y".repeat(81),
      audience: "SELECTED_PLAYERS",
    });
    expect(Object.fromEntries(issues)).toEqual({
      name: { key: "nameRequired" },
      roleLabel: { key: "tooLong", params: { max: 80 } },
      species: { key: "tooLong", params: { max: 80 } },
      recipientMemberIds: { key: "recipientsRequired" },
    });
  });

  it("adds, changes and removes the stat block against the version the form started from", () => {
    const base = npcFormOf(stored, null);
    expect(base).toMatchObject({ hasStatBlock: false, level: "" });

    const added = changesOf({ ...base, hasStatBlock: true, level: "5" }, base, null);
    expect(added).toEqual({ level: 5, statBlock: { ...statBlockValuesOf(blankStatBlockForm()), expectedVersion: null } });

    const withBlock = npcFormOf({ ...stored, level: 5, statBlock: { ...statBlockValuesOf(blankStatBlockForm()), version: 7, derived: {} } } as unknown as FullNpc, null);
    expect(withBlock).toMatchObject({ hasStatBlock: true, level: "5" });
    expect(changesOf(withBlock, withBlock, 7)).toEqual({});

    const stronger = { ...withBlock, abilities: { ...withBlock.abilities, str: { ...withBlock.abilities.str, score: "18" } } };
    const changed = changesOf(stronger, withBlock, 7);
    expect(Object.keys(changed.statBlock ?? {}).sort()).toEqual(["abilities", "expectedVersion"]);
    expect(changed.statBlock).toMatchObject({ expectedVersion: 7 });

    expect(changesOf({ ...withBlock, hasStatBlock: false }, withBlock, 7)).toEqual({ statBlock: null });
  });

  it("creates with a stat block only when it is on, and checks it then", () => {
    const form = { ...blankNpcForm(), name: "Brann", hasStatBlock: true, level: "21" };
    expect(createBodyOf(form)).toMatchObject({ name: "Brann", level: 21, statBlock: statBlockValuesOf(form) });
    expect(createBodyOf({ ...form, hasStatBlock: false })).not.toHaveProperty("statBlock");
    expect(checkNpc(form).get("level")).toEqual({ key: "level", params: { max: 20 } });
    expect(checkNpc({ ...form, hasStatBlock: false }).has("level")).toBe(false);
    expect(["combat.armorClass", "senses.DARKVISION", "traits.bite.name"].map(statBlockSectionOf)).toEqual([
      "statBlock",
      "statBlockDetails",
      "statBlockTraits",
    ]);
  });

  it("splits a relationship's sentence around the other person's name", () => {
    expect(aroundName(`Steht unter ${NAME_MARK}`)).toEqual({ before: "Steht unter ", after: "" });
    expect(aroundName(`Genießt kein Vertrauen bei ${NAME_MARK}.`)).toEqual({ before: "Genießt kein Vertrauen bei ", after: "." });
  });
});
