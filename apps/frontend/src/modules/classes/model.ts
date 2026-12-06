import type { BadgeTone } from "@/components/base/types";

import type { CastingType, HitDie } from "./api";

/** Hit dice in the order they are offered. */
export const HIT_DICE = ["D6", "D8", "D10", "D12"] as const satisfies readonly HitDie[];

/** Kinds of spellcasting in the order they are offered; labels in `classes.casting.<TYPE>`. */
export const CASTING_TYPES = ["FULL", "HALF", "PACT", "NONE"] as const satisfies readonly CastingType[];

/** Badge tone per kind of spellcasting (none gets no badge). */
export const CASTING_TONE: Record<Exclude<CastingType, "NONE">, BadgeTone> = {
  FULL: "violet",
  HALF: "blue",
  PACT: "rose",
};

/** The faces of a hit die (`D10` → 10), for the dice text. */
export const hitDieFaces = (hitDie: string) => Number(hitDie.replace(/^D/i, "")) || hitDie;
