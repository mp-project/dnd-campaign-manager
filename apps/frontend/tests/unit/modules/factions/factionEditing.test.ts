import { describe, expect, it } from "vitest";

import type { ContentShare } from "@/modules/content-shares/api";
import type { FullFaction } from "@/modules/factions/api";
import { blankFactionForm, changesOf, checkFaction, createBodyOf, factionFormOf } from "@/modules/factions/factionEditing";

const HARBOUR = "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

const stored = {
  view: "FULL",
  id: "5f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  assetId: "6f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  version: 3,
  assetVersion: 2,
  name: "Nordtorwache",
  summary: null,
  status: "ACTIVE",
  type: "GUARD",
  state: "ACTIVE",
  seatLocationAssetId: HARBOUR,
  approxMembers: 24,
  epithet: null,
  emblem: null,
  motto: "Wer zahlt, passiert.",
  goals: "",
  description: "",
  gmNotes: null,
  secret: "Bestechlich",
  secretRevealedAt: null,
  members: [],
  relationships: [],
} as unknown as FullFaction;

describe("faction editing", () => {
  it("fills the form from the faction and its share", () => {
    const share = { audience: "ALL_PLAYERS", recipientMemberIds: [] } as unknown as ContentShare;
    expect(factionFormOf(stored, share)).toMatchObject({
      audience: "ALL_PLAYERS",
      seatLocationAssetId: HARBOUR,
      approxMembers: "24",
      motto: "Wer zahlt, passiert.",
      secretRevealed: false,
    });
    expect(factionFormOf({ ...stored, approxMembers: null, seatLocationAssetId: null } as FullFaction, null)).toMatchObject({
      audience: "GM",
      approxMembers: "",
      seatLocationAssetId: "",
    });
  });

  it("sends only what changed; emptied values become null", () => {
    const base = factionFormOf(stored, null);
    expect(changesOf({ ...base, state: "WEAKENED" }, base)).toEqual({ state: "WEAKENED" });
    expect(changesOf({ ...base, approxMembers: " ", seatLocationAssetId: "", motto: "  " }, base)).toEqual({
      approxMembers: null,
      seatLocationAssetId: null,
      motto: null,
    });
    // Clearing the secret ends its reveal.
    const revealed = { ...base, secretRevealed: true };
    expect(changesOf({ ...revealed, secret: "" }, revealed)).toEqual({ secret: null, secretRevealed: false });
  });

  it("creates without empty values and without a reveal", () => {
    expect(createBodyOf({ ...blankFactionForm(), name: " Schmugglerring ", type: "UNDERGROUND", approxMembers: "9", secret: "x", secretRevealed: true })).toEqual({
      name: "Schmugglerring",
      type: "UNDERGROUND",
      status: "ACTIVE",
      state: "ACTIVE",
      approxMembers: 9,
      goals: "",
      description: "",
      secret: "x",
    });
  });

  it("checks name, estimate, chosen players and lengths like the API", () => {
    const issues = checkFaction({
      ...blankFactionForm(),
      approxMembers: "etwa 20",
      motto: "x".repeat(201),
      audience: "SELECTED_PLAYERS",
    });
    expect(Object.fromEntries(issues)).toEqual({
      name: { key: "nameRequired" },
      approxMembers: { key: "count" },
      motto: { key: "tooLong", params: { max: 200 } },
      recipientMemberIds: { key: "recipientsRequired" },
    });
    // A draft is shared with nobody, so it needs no players.
    expect(checkFaction({ ...blankFactionForm(), name: "Bund", status: "DRAFT", audience: "SELECTED_PLAYERS" }).size).toBe(0);
  });
});
