import { describe, expect, it } from "vitest";

import type { CharacterCasting, FullCharacter } from "@/modules/characters/api";
import { castable, spellsOfCasting } from "@/modules/characters/spellBook";
import type { SpellListItem } from "@/modules/spells/api";

const spell = (spellAssetId: string, level: number, origin: string, extra: Record<string, unknown> = {}) => ({
  spellAssetId,
  spellId: `${spellAssetId}-row`,
  name: spellAssetId,
  level,
  school: "EVOCATION",
  concentration: false,
  ritual: false,
  origin,
  source: "CLASS",
  sourceAssetId: "class",
  classKey: "main",
  ...extra,
});

const casting = (preparationMode: string): CharacterCasting =>
  ({ classKey: "main", preparationMode, maxSpellLevel: 2 }) as CharacterCasting;

const character = (spells: unknown[], prepared: string[]) =>
  ({
    computed: { spells },
    state: { preparedSpells: prepared.map((spellAssetId) => ({ classKey: "main", spellAssetId })) },
  }) as unknown as Pick<FullCharacter, "state" | "computed">;

describe("spellsOfCasting", () => {
  it("marks spellbook spells prepared from the state and offers rituals from the book", () => {
    const rows = spellsOfCasting(
      character([spell("light", 0, "CANTRIP"), spell("shield", 1, "SPELLBOOK"), spell("alarm", 1, "SPELLBOOK", { ritual: true })], ["shield"]),
      casting("SPELLBOOK"),
      null,
    );
    expect(rows.map((row) => [row.name, row.prepared, castable(row)])).toEqual([
      ["light", true, true],
      ["alarm", false, true],
      ["shield", true, true],
    ]);
  });

  it("lists the whole class list for casters preparing from it, without what the build already has", () => {
    const list = [
      { assetId: "bless", id: "b", name: "bless", level: 1, school: "ENCHANTMENT", requiresConcentration: true, isRitual: false },
      { assetId: "granted", id: "g", name: "granted", level: 1, school: "EVOCATION", requiresConcentration: false, isRitual: false },
      { assetId: "high", id: "h", name: "high", level: 5, school: "EVOCATION", requiresConcentration: false, isRitual: false },
    ] as unknown as SpellListItem[];
    const rows = spellsOfCasting(character([spell("granted", 1, "GRANTED")], ["bless"]), casting("PREPARED"), list);
    expect(rows.map((row) => [row.name, row.origin, row.prepared])).toEqual([
      ["bless", "LIST", true],
      ["granted", "GRANTED", true],
    ]);
  });
});
