/**
 * The spells the sheet shows per casting class: cantrips, known or spellbook spells and granted
 * ones from the build, with what is prepared in the live state; for classes preparing from their
 * whole list, the list's spells. Pure, so the rules of what is ready can be tested.
 */
import type { SpellListItem } from "@/modules/spells/api";

import type { CharacterCasting, CharacterSpell, FullCharacter } from "./api";

export type SheetSpell = {
  spellAssetId: string;
  spellId: string;
  name: string;
  level: number;
  school: string;
  concentration: boolean;
  ritual: boolean;
  /** `LIST`: on the list of a class preparing from its whole list, not in the build. */
  origin: CharacterSpell["origin"] | "LIST";
  /** Known, cantrips and granted spells are always ready; others when prepared. */
  alwaysReady: boolean;
  prepared: boolean;
};

const byLevelAndName = (a: SheetSpell, b: SheetSpell) => a.level - b.level || a.name.localeCompare(b.name);

/** Prepared spells of one class of the build, as the live state names them. */
export function preparedOf(character: Pick<FullCharacter, "state">, classKey: string): Set<string> {
  return new Set(character.state.preparedSpells.filter((entry) => entry.classKey === classKey).map((entry) => entry.spellAssetId));
}

export function spellsOfCasting(
  character: Pick<FullCharacter, "state" | "computed">,
  casting: CharacterCasting,
  listSpells: readonly SpellListItem[] | null,
): SheetSpell[] {
  const prepared = preparedOf(character, casting.classKey);
  const own = character.computed.spells
    .filter((spell) => spell.classKey === casting.classKey)
    .map(
      (spell): SheetSpell => ({
        spellAssetId: spell.spellAssetId,
        spellId: spell.spellId,
        name: spell.name,
        level: spell.level,
        school: spell.school,
        concentration: spell.concentration,
        ritual: spell.ritual,
        origin: spell.origin,
        alwaysReady: spell.origin !== "SPELLBOOK",
        prepared: spell.origin !== "SPELLBOOK" || prepared.has(spell.spellAssetId),
      }),
    );
  const present = new Set(own.map((spell) => spell.spellAssetId));
  const fromList =
    casting.preparationMode === "PREPARED"
      ? (listSpells ?? [])
          .filter((spell) => spell.level > 0 && spell.level <= casting.maxSpellLevel && !present.has(spell.assetId))
          .map(
            (spell): SheetSpell => ({
              spellAssetId: spell.assetId,
              spellId: spell.id,
              name: spell.name,
              level: spell.level,
              school: spell.school,
              concentration: spell.requiresConcentration,
              ritual: spell.isRitual,
              origin: "LIST",
              alwaysReady: false,
              prepared: prepared.has(spell.assetId),
            }),
          )
      : [];
  return [...own, ...fromList].sort(byLevelAndName);
}

/** What a casting class still has to pick: cantrips and known spells by its table, or a spellbook without any spell. */
export function missingSpells(character: Pick<FullCharacter, "computed">, casting: CharacterCasting): { cantrips: number; spells: number; spellbook: boolean } {
  const chosen = character.computed.spells.filter((spell) => spell.classKey === casting.classKey && spell.origin !== "GRANTED");
  const leveled = chosen.filter((spell) => spell.level > 0).length;
  return {
    cantrips: Math.max(0, (casting.cantripsKnown ?? 0) - (chosen.length - leveled)),
    spells: casting.preparationMode === "KNOWN" ? Math.max(0, (casting.spellsKnown ?? 0) - leveled) : 0,
    spellbook: casting.preparationMode === "SPELLBOOK" && leveled === 0,
  };
}

/** Spells feats give (Magic Initiate …): always ready, belonging to no class. */
export function otherSpells(character: Pick<FullCharacter, "computed">): SheetSpell[] {
  return character.computed.spells
    .filter((spell) => spell.classKey === null)
    .map((spell) => ({
      spellAssetId: spell.spellAssetId,
      spellId: spell.spellId,
      name: spell.name,
      level: spell.level,
      school: spell.school,
      concentration: spell.concentration,
      ritual: spell.ritual,
      origin: spell.origin,
      alwaysReady: true,
      prepared: true,
    }))
    .sort(byLevelAndName);
}

/** Whether a spell can be cast now: ready, or a spellbook ritual (cast from the book without preparing). */
export const castable = (spell: SheetSpell) => spell.prepared || (spell.origin === "SPELLBOOK" && spell.ritual);
