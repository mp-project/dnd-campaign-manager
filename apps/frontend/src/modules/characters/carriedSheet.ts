import { foldText } from "@/core/search/settledTerm";

import type { CharacterCasting, CreateCharacterBody } from "./api";
import { type Build, totalLevel } from "./build";

type CarriedOver = NonNullable<CreateCharacterBody["carriedOver"]>;
type Details = Pick<CreateCharacterBody, "alignment" | "age" | "height" | "weight" | "appearance" | "personality" | "ideals" | "bonds" | "flaws" | "backstory">;

/** What the sheet names and the campaign doesn't have for sure; chosen by hand. */
type OpenField = { field: "species" | "class" | "subclass" | "background" | "alignment" | "skills" | "languages"; text: string };

/**
 * What a filled PDF sheet brings beside the build, kept with the wizard's draft and written when the
 * character is created. `lostItems` and `lostSpells` are lines nothing in the compendium fits.
 */
export type CarriedSheet = {
  details: Details;
  items: NonNullable<CarriedOver["items"]>;
  coins: NonNullable<CarriedOver["coins"]>;
  experience: number;
  hitPoints: { current: number | null; temporary: number };
  /** By class asset, since another class chosen later keeps the row's key. */
  prepared: { classAssetId: string; spellAssetId: string; level: number }[];
  open: OpenField[];
  /** How many classes the sheet names. */
  classes: number;
  lostItems: string[];
  lostSpells: string[];
};

/** What still waits for a choice by hand, given the build as it is now. */
export function stillOpen(carried: CarriedSheet, build: Build): OpenField[] {
  const chosen: Partial<Record<OpenField["field"], boolean>> = {
    species: !!build.species,
    background: !!build.background,
    class: build.classes.length >= carried.classes,
    subclass: build.classes.some((row) => row.subclassAssetId),
  };
  return carried.open.filter(({ field }) => !chosen[field]);
}

/** Spells of the sheet the character still doesn't have, once some were chosen by hand. */
export function stillLostSpells(carried: CarriedSheet, spells: readonly { name: string }[]): string[] {
  const own = new Set(spells.map((spell) => foldText(spell.name)));
  return carried.lostSpells.filter((name) => !own.has(foldText(name)));
}

const plain = (text: string) => text.replace(/[\\`*_[\]<>#]/g, "\\$&");

/**
 * The part of the request that creates the character: its details, what nothing fits as a list below
 * the backstory (`heading`), and what it owns. Prepared are only spells the build's classes still
 * prepare, no more than they may.
 */
export function carriedBody(
  carried: CarriedSheet,
  build: Build,
  castings: readonly CharacterCasting[],
  lost: readonly string[],
  heading: string,
): Details & Pick<CreateCharacterBody, "carriedOver"> {
  const list = lost.length ? `**${plain(heading)}**\n\n${lost.map((line) => `- ${plain(line)}`).join("\n")}` : "";
  const backstory = [carried.details.backstory, list].filter(Boolean).join("\n\n");

  const preparedSpells = castings.flatMap((casting) => {
    const row = build.classes.find((entry) => entry.key === casting.classKey);
    if (!row || (casting.preparationMode !== "PREPARED" && casting.preparationMode !== "SPELLBOOK")) return [];
    return carried.prepared
      .filter((spell) => spell.classAssetId === row.classAssetId)
      .filter((spell) => (casting.preparationMode === "SPELLBOOK" ? (row.spells ?? []).includes(spell.spellAssetId) : spell.level <= casting.maxSpellLevel))
      .slice(0, casting.preparedSpells ?? undefined)
      .map(({ spellAssetId }) => ({ classKey: casting.classKey, spellAssetId }));
  });

  return {
    ...carried.details,
    ...(backstory ? { backstory } : {}),
    carriedOver: {
      items: carried.items,
      coins: carried.coins,
      experience: carried.experience,
      hitPoints: totalLevel(build) ? carried.hitPoints.current : null,
      temporaryHitPoints: carried.hitPoints.temporary,
      preparedSpells,
    },
  };
}
