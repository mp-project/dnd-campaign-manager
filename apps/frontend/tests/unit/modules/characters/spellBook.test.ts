import { describe, expect, it } from "vitest";

import type { CharacterCasting, FullCharacter } from "@/modules/characters/api";
import { missingSpells, castable, spellsOfCasting } from "@/modules/characters/spellBook";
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

describe("missingSpells", () => {
  const spell = (level: number, origin = "KNOWN") => ({ classKey: "a", level, origin });
  const missing = (casting: object, spells: object[]) => missingSpells({ computed: { spells } } as never, { classKey: "a", ...casting } as never);

  it("counts what the table allows against what was chosen", () => {
    expect(missing({ preparationMode: "KNOWN", cantripsKnown: 2, spellsKnown: 4 }, [spell(0), spell(1), spell(1, "GRANTED")])).toEqual({
      cantrips: 1,
      spells: 3,
      spellbook: false,
    });
  });
  it("names a spellbook without spells", () => {
    expect(missing({ preparationMode: "SPELLBOOK", cantripsKnown: 1, spellsKnown: null }, [spell(0)])).toEqual({ cantrips: 0, spells: 0, spellbook: true });
  });
});
