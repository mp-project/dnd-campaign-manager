import { describe, expect, it } from "vitest";

import type { FactionListItem } from "@/modules/factions/api";
import { compareFactions, type FactionCriteria, factionMatches, orderRelationships, relationshipKey } from "@/modules/factions/model";

const ref = (name: string) => ({ assetId: `asset-${name}`, name });

const full = (id: string, name: string, extra: Partial<Extract<FactionListItem, { view: "FULL" }>> = {}) =>
  ({
    id,
    name,
    view: "FULL",
    assetId: `asset-${id}`,
    type: "GUILD",
    state: "ACTIVE",
    epithet: null,
    summary: null,
    seat: null,
    leaders: [],
    memberCount: 0,
    relationships: [],
    membership: null,
    updatedAt: "2026-12-01T10:00:00.000Z",
    ...extra,
  }) as unknown as FactionListItem;

const player = (id: string, name: string) => ({ ...full(id, name), view: "PLAYER" }) as unknown as FactionListItem;

const NONE: FactionCriteria = { needle: "", types: [], states: [], seats: [], visibility: [], visibilityOf: () => null };

describe("factions model", () => {
  it("finds factions by name, epithet, summary and leader", () => {
    const guard = full("1", "Nordtorwache", { epithet: "Die Blauen", leaders: [ref("Rovan")] });

    expect(factionMatches(guard, { ...NONE, needle: "blauen" })).toBe(true);
    expect(factionMatches(guard, { ...NONE, needle: "rovan" })).toBe(true);
    expect(factionMatches(guard, { ...NONE, needle: "gilde" })).toBe(false);
  });

  it("filters by kind, seat, state and visibility; the state only in the full view", () => {
    const guard = full("1", "Nordtorwache", { type: "GUARD", state: "WEAKENED", seat: ref("Grauhafen") });

    expect(factionMatches(guard, { ...NONE, types: ["GUARD", "ORDER"] })).toBe(true);
    expect(factionMatches(guard, { ...NONE, types: ["ORDER"] })).toBe(false);
    expect(factionMatches(guard, { ...NONE, seats: ["asset-Grauhafen"] })).toBe(true);
    expect(factionMatches(guard, { ...NONE, states: ["WEAKENED"] })).toBe(true);
    expect(factionMatches(player("2", "Ring"), { ...NONE, states: ["ACTIVE"] })).toBe(false);
    // While the shares are unknown, the visibility filter matches nothing.
    expect(factionMatches(guard, { ...NONE, visibility: ["gm"] })).toBe(false);
    expect(factionMatches(guard, { ...NONE, visibility: ["gm"], visibilityOf: () => "gm" })).toBe(true);
  });

  it("sorts by name, by known members and by last change", () => {
    const rows = [
      full("1", "Tempel", { memberCount: 2, updatedAt: "2026-12-03T10:00:00.000Z" }),
      full("2", "Gilde", { memberCount: 5, updatedAt: "2026-12-01T10:00:00.000Z" }),
      full("3", "Bund", { memberCount: 2, updatedAt: "2026-12-02T10:00:00.000Z" }),
    ];
    const names = (sort: string) => [...rows].sort(compareFactions(sort)).map((row) => row.name);

    expect(names("name")).toEqual(["Bund", "Gilde", "Tempel"]);
    expect(names("members")).toEqual(["Gilde", "Bund", "Tempel"]);
    expect(names("updated")).toEqual(["Tempel", "Bund", "Gilde"]);
  });

  it("orders relationships from close to hostile and reads them the same from both sides", () => {
    const relations = [
      { kind: "HOSTILE" as const, faction: ref("Ring") },
      { kind: "ALLIED" as const, faction: ref("Tempel") },
      { kind: "ALLIED" as const, faction: ref("Bund") },
    ];

    expect(orderRelationships(relations).map((relation) => relation.faction.name)).toEqual(["Bund", "Tempel", "Ring"]);
    expect(relationshipKey("RIVAL")).toBe("factions.relationshipLines.RIVAL");
  });
});
