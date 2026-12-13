import { describe, expect, it } from "vitest";

import type { CharacterListItem, CharacterState } from "@/modules/characters/api";
import { characterMatches, classLineOf, compareCharacters } from "@/modules/characters/model";
import { tabOfRoute } from "@/modules/characters/routes";
import { facesOf, hitPointsBack } from "@/modules/characters/stateEditing";

const state = (patch: Partial<CharacterState> = {}): CharacterState =>
  ({
    hitPoints: { current: 10, max: 20, temp: 3 },
    deathSaves: { successes: 0, failures: 0, stable: false, dying: false, dead: false },
    concentration: null,
    ...patch,
  }) as CharacterState;

describe("hitPointsBack", () => {
  it("sets current and temporary hit points back when only they changed", () => {
    expect(hitPointsBack(state(), state({ hitPoints: { current: 4, max: 20, temp: 0 } }) as CharacterState)).toEqual([
      { action: "SET_HIT_POINTS", current: 10 },
      { action: "SET_TEMP_HIT_POINTS", amount: 3 },
    ]);
  });

  it("offers no undo when death saves or concentration changed too", () => {
    const dying = state({ deathSaves: { successes: 0, failures: 1, stable: false, dying: true, dead: false } } as Partial<CharacterState>);
    expect(hitPointsBack(state(), dying)).toBeNull();
    const concentrating = state({ concentration: { spellAssetId: "s", level: 1 } } as Partial<CharacterState>);
    expect(hitPointsBack(concentrating, state())).toBeNull();
  });
});

describe("character helpers", () => {
  const row = (patch: Partial<CharacterListItem>) =>
    ({
      name: "Mira",
      summary: null,
      species: null,
      playerId: null,
      level: 1,
      updatedAt: "2026-12-01T00:00:00Z",
      classes: [],
      ...patch,
    }) as unknown as CharacterListItem;

  it("names classes with subclass and level and leaves unreadable ones out", () => {
    const line = classLineOf(
      row({
        classes: [
          { class: { name: "Kämpfer" }, subclass: { name: "Champion" }, level: 3 },
          { class: null, subclass: null, level: 1 },
        ],
      } as never),
    );
    expect(line).toBe("Kämpfer (Champion) 3");
  });

  it("filters by player and text and sorts by level, change or name", () => {
    const playerName = () => "";
    expect(characterMatches(row({ playerId: null }), { needle: "", players: ["none"], playerName })).toBe(true);
    expect(characterMatches(row({ playerId: "p" }), { needle: "", players: ["none"], playerName })).toBe(false);
    expect(characterMatches(row({}), { needle: "mir", players: [], playerName })).toBe(true);
    const rows = [row({ name: "B", level: 2 }), row({ name: "A", level: 5 })];
    expect([...rows].sort(compareCharacters("level")).map((entry) => entry.name)).toEqual(["A", "B"]);
    expect([...rows].sort(compareCharacters("name")).map((entry) => entry.name)).toEqual(["A", "B"]);
  });

  it("knows the sheet tab of a route and the faces of a die", () => {
    expect(tabOfRoute("campaign-character-spells")).toBe("spells");
    expect(tabOfRoute("player-character")).toBe("values");
    expect(facesOf("D10")).toBe(10);
  });
});
