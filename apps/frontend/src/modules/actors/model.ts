import type { ApiData } from "@/core/api/client";
import { ABILITIES, SKILL_ABILITIES } from "@/core/rules/vocabulary";

type FullMonster = Extract<ApiData<"getMonster">, { view: "FULL" }>;

/**
 * A stat block as answers carry it: the stored parts (traits with rendered texts), the computed
 * values (`derived`) and the actor's version. Monsters and persons share the one format of the
 * backend's `actors` module.
 */
export type StatBlock = FullMonster["statBlock"];
export type StatBlockTrait = StatBlock["traits"][number];
export type Derived = StatBlock["derived"];
/** The stored parts of a stat block, as create and update requests take them. */
export type StatBlockValues = Omit<StatBlock, "version" | "derived" | "traits"> & {
  traits: Array<Omit<StatBlockTrait, "descriptionHtml">>;
};
export type StatBlockPart = keyof StatBlockValues;

/** The parts of a stat block, each sent whole when it changes. */
export const STAT_BLOCK_PARTS = [
  "size",
  "creatureType",
  "creatureSubtype",
  "alignment",
  "abilities",
  "skills",
  "speeds",
  "senses",
  "languages",
  "defenses",
  "combat",
  "traits",
] as const satisfies readonly StatBlockPart[];

export const SKILL_PROFICIENCIES = ["PROFICIENT", "EXPERTISE", "HALF"] as const;
/** Traits and the kinds of actions, in the order a stat block prints them. */
export const TRAIT_KINDS = ["TRAIT", "ACTION", "BONUS_ACTION", "REACTION", "LEGENDARY", "LAIR"] as const;
export const ATTACK_TYPES = ["MELEE_WEAPON", "RANGED_WEAPON", "MELEE_SPELL", "RANGED_SPELL"] as const;
export const DAMAGE_DIE_FACES = [4, 6, 8, 10, 12, 20] as const;
/** At most this many entries in one list of a stat block (skills, senses, traits …). */
export const STAT_BLOCK_LIST_MAX = 40;
export const TRAIT_TEXT_MAX = 5_000;

/** Dice as written in a stat block: `7d8`, `7d8 + 14`, `2d6 - 1`. */
export const HIT_POINT_FORMULA = /^(\d{1,3})d(4|6|8|10|12|20)(?:\s*([+-])\s*(\d{1,4}))?$/;

/** The modifier of an ability score: 10 and 11 give +0, every two points one more. */
export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

/** The average of a hit point formula, rounded down as stat blocks print it (`2d8 + 2` → 11); null if unreadable. */
export function averageHitPoints(formula: string): number | null {
  const match = HIT_POINT_FORMULA.exec(formula.trim());
  if (!match) return null;
  const [, count, faces, sign, bonus] = match;
  const dice = Number(count) * ((Number(faces) + 1) / 2);
  const flat = bonus ? Number(bonus) * (sign === "-" ? -1 : 1) : 0;
  return Math.max(1, Math.floor(dice + flat));
}

const PROFICIENCY_FACTOR = { NONE: 0, HALF: 0.5, PROFICIENT: 1, EXPERTISE: 2 } as const;

/**
 * What follows from a stat block's base values, the same rule as the backend's `deriveStatBlock`
 * (so editors show the values while they are typed; `tests/unit/modules/actors/model.test.ts`
 * keeps both alike). `proficiencyBonus` is the one of the challenge rating or level unless the stat
 * block names its own; given values win over computed ones.
 */
export function deriveStatBlock(
  block: Pick<StatBlockValues, "abilities" | "skills" | "combat">,
  context: { proficiencyBonus: number },
): Derived {
  const proficiencyBonus = block.combat.proficiencyBonus ?? context.proficiencyBonus;
  const modifierOf = (ability: (typeof ABILITIES)[number]) => abilityModifier(block.abilities[ability].score);
  const abilities = Object.fromEntries(
    ABILITIES.map((ability) => {
      const entry = block.abilities[ability];
      const modifier = modifierOf(ability);
      return [
        ability,
        { score: entry.score, modifier, savingThrow: entry.savingThrowOverride ?? modifier + (entry.savingThrowProficient ? proficiencyBonus : 0) },
      ];
    }),
  ) as Derived["abilities"];
  const skills = block.skills.map((entry) => ({
    skill: entry.skill,
    bonus: entry.bonusOverride ?? modifierOf(SKILL_ABILITIES[entry.skill]) + Math.floor(proficiencyBonus * PROFICIENCY_FACTOR[entry.proficiency]),
  }));
  const perception = skills.find((entry) => entry.skill === "perception")?.bonus ?? modifierOf("wis");
  const formula = block.combat.hitPointFormula;
  return {
    proficiencyBonus,
    armorClass: block.combat.armorClass ?? 10 + modifierOf("dex"),
    hitPoints: block.combat.hitPointMaximum ?? (formula ? averageHitPoints(formula) : null),
    initiative: block.combat.initiativeBonus ?? modifierOf("dex"),
    passivePerception: 10 + perception,
    abilities,
    skills,
  };
}
