import type { SPELL_ORIGINS } from "#src/modules/characters/domain/CharacterState";

/** A spell as the character's sheet needs it, loaded by the caller. */
export type SpellFacts = {
  spellAssetId: string;
  spellId: string;
  name: string;
  level: number;
  school: string;
  concentration: boolean;
  ritual: boolean;
  /** Spell lists (asset ids) the spell belongs to that the campaign may use. */
  listAssetIds: readonly string[];
};

/** The casting of one class of the build at its level, with what the build chose for it. */
export type ClassCastingInput = {
  classKey: string;
  classIndex: number;
  source: "CLASS" | "SUBCLASS";
  sourceAssetId: string;
  classLevel: number;
  profile: {
    castingType: string;
    spellcastingAbility: string | null;
    unlockLevel: number | null;
    preparationMode: string;
    spellListAssetId: string | null;
    multiclassNumerator: number | null;
    multiclassDenominator: number | null;
    levels: readonly {
      level: number;
      cantripsKnown: number | null;
      spellsKnown: number | null;
      preparedSpells: number | null;
      spellSlots: readonly number[];
      pactSlotLevel: number | null;
    }[];
  };
  cantrips: readonly string[];
  spells: readonly string[];
  /** Spells the subclass gives up to the class level: always prepared, or added to the class's list. */
  grants: readonly { spellAssetId: string; mode: string; sourceAssetId: string }[];
  /** What the stored build had for this class, so a write is strict only about what it adds. */
  previous: { cantrips: readonly string[]; spells: readonly string[] } | null;
};

export type CharacterSpell = {
  spellAssetId: string;
  spellId: string;
  name: string;
  level: number;
  school: string;
  concentration: boolean;
  ritual: boolean;
  origin: (typeof SPELL_ORIGINS)[number];
  source: "CLASS" | "SUBCLASS" | "FEAT" | "SPECIES" | "BACKGROUND";
  sourceAssetId: string;
  classKey: string | null;
};

export type ClassCasting = {
  classKey: string;
  source: "CLASS" | "SUBCLASS";
  sourceAssetId: string;
  classLevel: number;
  castingType: string;
  spellcastingAbility: string | null;
  preparationMode: string;
  spellListAssetId: string | null;
  /** Highest spell level the class's own table gives slots of (pact slots included); 0: cantrips only. */
  maxSpellLevel: number;
  cantripsKnown: number | null;
  spellsKnown: number | null;
  preparedSpells: number | null;
};

type SpellIssue = { path: (string | number)[]; code: string; message: string };

/** The row of the casting's table for its level: the highest row at or below it. */
function rowAt(input: ClassCastingInput) {
  return [...input.profile.levels].filter((row) => row.level <= input.classLevel).sort((a, b) => b.level - a.level)[0] ?? null;
}

/**
 * Checks the spells a class of the build chose against its casting at its level: cantrips are
 * level 0, spells between 1 and the highest level its table casts, every one on the class's list
 * (or added to it by the subclass), and not more than its table knows. Casters preparing from their
 * whole list keep no spells in the build. `isNew` says which issues refuse a write: those about
 * spells it adds and counts it raises; the rest are read as issues.
 */
export function checkClassSpells(
  input: ClassCastingInput,
  facts: ReadonlyMap<string, SpellFacts>,
): { casting: ClassCasting | null; spells: CharacterSpell[]; issues: (SpellIssue & { isNew: boolean })[] } {
  const issues: (SpellIssue & { isNew: boolean })[] = [];
  const row = rowAt(input);
  const active = input.profile.castingType !== "NONE" && row !== null && input.classLevel >= (input.profile.unlockLevel ?? 1);
  const maxSpellLevel = row
    ? Math.max(
        row.spellSlots.reduce((max, count, index) => (count > 0 ? index + 1 : max), 0),
        row.pactSlotLevel ?? 0,
      )
    : 0;
  const mode = input.profile.preparationMode;
  const addedToList = new Set(input.grants.filter((grant) => grant.mode === "ADDED_TO_LIST").map((grant) => grant.spellAssetId));
  const base = ["classes", input.classIndex];
  const issue = (path: (string | number)[], code: string, message: string, isNew: boolean) =>
    issues.push({ path: [...base, ...path], code, message, isNew });
  const spells: CharacterSpell[] = [];
  const of = (fact: SpellFacts, origin: CharacterSpell["origin"]): CharacterSpell => ({
    spellAssetId: fact.spellAssetId,
    spellId: fact.spellId,
    name: fact.name,
    level: fact.level,
    school: fact.school,
    concentration: fact.concentration,
    ritual: fact.ritual,
    origin,
    source: input.source,
    sourceAssetId: input.sourceAssetId,
    classKey: input.classKey,
  });

  for (const field of ["cantrips", "spells"] as const) {
    const ids = input[field];
    const before = new Set(input.previous?.[field] ?? []);

    if (ids.length > 0 && !active) {
      issue([field], "NO_SPELLCASTING", "The class casts no spells at its level", ids.some((id) => !before.has(id)));
      continue;
    }
    if (field === "spells" && ids.length > 0 && mode === "PREPARED") {
      issue([field], "SPELLS_NOT_KEPT", "The class prepares from its whole list and keeps no spells", ids.some((id) => !before.has(id)));
      continue;
    }

    const limit = field === "cantrips" ? (row?.cantripsKnown ?? 0) : mode === "KNOWN" ? (row?.spellsKnown ?? null) : null;
    if (limit !== null && ids.length > limit) {
      issue(
        [field],
        field === "cantrips" ? "TOO_MANY_CANTRIPS" : "TOO_MANY_SPELLS",
        `The class knows ${limit} at its level`,
        ids.length > (input.previous?.[field].length ?? 0),
      );
    }

    ids.forEach((id, position) => {
      const isNew = !before.has(id);
      const fact = facts.get(id);

      if (!fact) {
        issue([field, position], "SOURCE_MISSING", "The content no longer exists", isNew);
        return;
      }
      if (field === "cantrips" ? fact.level !== 0 : fact.level < 1 || fact.level > maxSpellLevel) {
        issue([field, position], "SPELL_LEVEL", "The spell's level doesn't fit", isNew);
        return;
      }
      const listed =
        addedToList.has(id) || (input.profile.spellListAssetId !== null && fact.listAssetIds.includes(input.profile.spellListAssetId));
      if (!listed) {
        issue([field, position], "SPELL_NOT_ON_LIST", "The spell is not on the class's spell list", isNew);
        return;
      }
      spells.push(of(fact, field === "cantrips" ? "CANTRIP" : mode === "SPELLBOOK" ? "SPELLBOOK" : "KNOWN"));
    });
  }

  for (const grant of input.grants) {
    const fact = facts.get(grant.spellAssetId);
    if (grant.mode !== "ALWAYS_PREPARED" || !fact) continue;
    spells.push({ ...of(fact, "GRANTED"), source: "SUBCLASS", sourceAssetId: grant.sourceAssetId });
  }

  const casting: ClassCasting | null =
    input.profile.castingType === "NONE"
      ? null
      : {
          classKey: input.classKey,
          source: input.source,
          sourceAssetId: input.sourceAssetId,
          classLevel: input.classLevel,
          castingType: input.profile.castingType,
          spellcastingAbility: input.profile.spellcastingAbility,
          preparationMode: mode,
          spellListAssetId: input.profile.spellListAssetId,
          maxSpellLevel: active ? maxSpellLevel : 0,
          cantripsKnown: active ? (row?.cantripsKnown ?? null) : null,
          spellsKnown: active ? (row?.spellsKnown ?? null) : null,
          preparedSpells: active ? (row?.preparedSpells ?? null) : null,
        };

  return { casting, spells, issues };
}

/**
 * How many spells a caster prepares whose table names no count, as before 2024: its spellcasting
 * modifier plus its multiclass share of the class level, at least one.
 */
export function preparedByAbility(
  profile: { multiclassNumerator: number | null; multiclassDenominator: number | null },
  classLevel: number,
  modifier: number,
): number {
  return Math.max(1, modifier + Math.floor((classLevel * (profile.multiclassNumerator ?? 1)) / (profile.multiclassDenominator ?? 1)));
}
