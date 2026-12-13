import { describe, expect, it } from "vitest";

import type { NpcListItem } from "@/modules/npcs/api";
import { initialsOf } from "@/core/ui/initials";
import { compareNpcs, type NpcCriteria, npcMatches, orderRelationships, relationshipKey, speciesNameOf } from "@/modules/npcs/model";

const full = (id: string, name: string, extra: Partial<Extract<NpcListItem, { view: "FULL" }>> = {}) =>
  ({
    id,
    name,
    view: "FULL",
    role: "NEUTRAL",
    roleLabel: null,
    epithet: null,
    summary: null,
    species: null,
    speciesText: null,
    location: null,
    attitude: "NEUTRAL",
    lifeStatus: "ALIVE",
    updatedAt: "2026-12-01T10:00:00.000Z",
    ...extra,
  }) as unknown as NpcListItem;

const player = (id: string, name: string) => ({ ...full(id, name), view: "PLAYER" }) as unknown as NpcListItem;

const NONE: NpcCriteria = {
  needle: "",
  roles: [],
  attitudes: [],
  lifeStatuses: [],
  locations: [],
  visibility: [],
  visibilityOf: () => "gm",
};

describe("persons model", () => {
  it("takes the first letters of the first and the last word", () => {
    expect(initialsOf("Hauptmann Rovan")).toBe("HR");
    expect(initialsOf("  mara von der Lichtwacht ")).toBe("ML");
    expect(initialsOf("Schattenhand")).toBe("S");
    expect(initialsOf("")).toBe("");
  });

  it("names the species by its content, else by the free text", () => {
    expect(speciesNameOf({ species: { name: "Elf" }, speciesText: null })).toBe("Elf");
    expect(speciesNameOf({ species: null, speciesText: "Halbriese" })).toBe("Halbriese");
    expect(speciesNameOf({ species: null, speciesText: null })).toBeNull();
  });

  it("searches name, epithet, summary, role label and species, ignoring case and accents", () => {
    const rovan = full("a", "Rovan", { epithet: "Der Eiserne", speciesText: "Mensch", roleLabel: "Wachhauptmann" });
    const matches = (needle: string) => npcMatches(rovan, { ...NONE, needle });
    expect(matches("eiserne")).toBe(true);
    expect(matches("mensch")).toBe(true);
    expect(matches("wachhaupt")).toBe(true);
    expect(matches("elf")).toBe(false);
  });

  it("filters attitude and life status only in the full view", () => {
    expect(npcMatches(full("a", "Rovan", { attitude: "HOSTILE" }), { ...NONE, attitudes: ["HOSTILE"] })).toBe(true);
    expect(npcMatches(player("b", "Mara"), { ...NONE, attitudes: ["NEUTRAL"] })).toBe(false);
    expect(npcMatches(full("a", "Rovan", { lifeStatus: "DEAD" }), { ...NONE, lifeStatuses: ["ALIVE"] })).toBe(false);
  });

  it("matches no visibility while the shares aren't known", () => {
    const rovan = full("a", "Rovan");
    expect(npcMatches(rovan, { ...NONE, visibility: ["gm"], visibilityOf: () => null })).toBe(false);
    expect(npcMatches(rovan, { ...NONE, visibility: ["gm"] })).toBe(true);
    expect(npcMatches(rovan, { ...NONE, visibilityOf: () => null })).toBe(true);
  });

  it("filters by the place a person stays at", () => {
    const at = full("a", "Rovan", { location: { assetId: "gate", name: "Nordtor" } } as never);
    expect(npcMatches(at, { ...NONE, locations: ["gate"] })).toBe(true);
    expect(npcMatches(full("b", "Mara"), { ...NONE, locations: ["gate"] })).toBe(false);
  });

  it("sorts by name, by attitude (hostile first) or last changed first", () => {
    const people = [
      full("a", "Rovan", { attitude: "ALLIED", updatedAt: "2026-12-03T00:00:00.000Z" }),
      full("b", "Mara", { attitude: "HOSTILE", updatedAt: "2026-12-01T00:00:00.000Z" }),
      player("c", "Anselm"),
    ];
    const order = (sort: string) => [...people].sort(compareNpcs(sort)).map((npc) => npc.name);
    expect(order("name")).toEqual(["Anselm", "Mara", "Rovan"]);
    expect(order("attitude")).toEqual(["Mara", "Anselm", "Rovan"]);
    expect(order("updated")).toEqual(["Rovan", "Anselm", "Mara"]);
  });

  it("lists the person's own relationships first, each part by name, worded from its side", () => {
    const relations = [
      { direction: "IN" as const, kind: "SUBORDINATE" as const, person: { name: "Anselm" } },
      { direction: "OUT" as const, kind: "ALLY" as const, person: { name: "Rovan" } },
      { direction: "OUT" as const, kind: "DISTRUSTS" as const, person: { name: "Mara" } },
    ];
    expect(orderRelationships(relations).map((relation) => relation.person.name)).toEqual(["Mara", "Rovan", "Anselm"]);
    expect(relationshipKey(relations[0]!)).toBe("npcs.relationshipLines.IN.SUBORDINATE");
  });
});
