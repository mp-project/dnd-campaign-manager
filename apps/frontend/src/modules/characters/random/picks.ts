import { ABILITIES, type Ability, LANGUAGES, SKILL_ABILITIES, SKILLS } from "@/core/rules/vocabulary";

import { type AbilityScores, STANDARD_ARRAY } from "../build";

/** A number in [0, 1), `Math.random` outside of tests. */
export type Random = () => number;

/** One entry, the heavier ones more often; undefined from nothing. */
export function pick<T>(entries: readonly T[], random: Random, weightOf: (entry: T) => number = () => 1): T | undefined {
  const weights = entries.map((entry) => Math.max(0, weightOf(entry)));
  let left = random() * weights.reduce((sum, weight) => sum + weight, 0);
  for (const [index, entry] of entries.entries()) {
    left -= weights[index]!;
    if (left < 0) return entry;
  }
  return entries.at(-1);
}

/** Up to `count` different entries. */
export function pickSome<T>(entries: readonly T[], count: number, random: Random, weightOf?: (entry: T) => number): T[] {
  const rest = [...entries];
  const taken: T[] = [];
  while (taken.length < count && rest.length) {
    const entry = pick(rest, random, weightOf)!;
    taken.push(entry);
    rest.splice(rest.indexOf(entry), 1);
  }
  return taken;
}

type Primary = { combinationMode: string; abilities: readonly string[] };

/**
 * The abilities from the most to the least important for a class: its primary ones (one of them where
 * one is enough), Constitution, Dexterity, then the rest in any order.
 */
export function abilityOrder(primary: Primary, random: Random): Ability[] {
  const known = ABILITIES.filter((ability) => primary.abilities.includes(ability));
  const first = primary.combinationMode === "ANY" ? pickSome(known, 1, random) : primary.abilities.filter((ability): ability is Ability => known.includes(ability as Ability));
  return [...new Set<Ability>([...first, "con", "dex", ...pickSome(ABILITIES, ABILITIES.length, random)])];
}

/** The standard array dealt in this order, the highest value first. */
export const scoresInOrder = (order: readonly Ability[]) =>
  Object.fromEntries(order.map((ability, index) => [ability, STANDARD_ARRAY[index]!])) as AbilityScores;

/** Points for abilities of these options, as many as allowed on the most important ones. */
export function allocateInOrder(
  options: readonly string[],
  allocation: { total: number; maximumPerAbility: number },
  order: readonly Ability[],
): Partial<Record<Ability, number>> {
  const points: Partial<Record<Ability, number>> = {};
  let left = allocation.total;
  for (const ability of order) {
    if (!left) break;
    if (!options.includes(ability)) continue;
    points[ability] = Math.min(left, allocation.maximumPerAbility);
    left -= points[ability]!;
  }
  return points;
}

/** The skill a value names (`stealth`, `skill.stealth`). */
export const skillOf = (value: string) => SKILLS.find((skill) => value === skill || value === `skill.${skill}`) ?? null;

/** Skills of the abilities that matter most come up more often. */
export function skillWeight(value: string, order: readonly Ability[]): number {
  const skill = skillOf(value);
  if (!skill) return 1;
  const rank = order.indexOf(SKILL_ABILITIES[skill]);
  return rank < 0 ? 1 : ABILITIES.length - rank;
}

/** Languages a character may simply know: not the secret ones, common ones more often than rare ones. */
const SECRET_LANGUAGES: readonly string[] = ["druidic", "thieves-cant"];
const RARE_FROM = LANGUAGES.indexOf("abyssal");
export const languageWeight = (value: string) => {
  const at = (LANGUAGES as readonly string[]).indexOf(value);
  return SECRET_LANGUAGES.includes(value) ? 0 : at >= RARE_FROM ? 1 : 4;
};
export const OPEN_LANGUAGES = LANGUAGES.filter((language) => !SECRET_LANGUAGES.includes(language));

export type Gear = {
  category: string;
  armorCategory: string | null;
  weaponCategory: string | null;
  weaponCombatType: string | null;
  weaponProperties: readonly string[];
  damageDiceCount: number | null;
  assetId: string;
};
export type Wearer = {
  scores: AbilityScores;
  small: boolean;
  /** Armor and weapon trainings by code, single weapons by asset. */
  trained: ReadonlySet<string>;
};

/** What something costs that the character isn't trained with; above everything that merely suits badly. */
export const UNTRAINED = 4;

/** Whether the character is trained with a weapon, by its category or by itself. */
export const isTrained = (weapon: { weaponCategory: string | null; assetId: string }, { trained }: Pick<Wearer, "trained">) =>
  trained.has((weapon.weaponCategory ?? "").toLowerCase()) || trained.has(weapon.assetId);

/** How badly a piece of equipment suits a character: 0 fits, `UNTRAINED` it can't use it. */
export function misfit(gear: Gear, wearer: Wearer): number {
  const { scores, small, trained } = wearer;
  if (gear.category === "ARMOR" || gear.category === "SHIELD") {
    const training = gear.category === "SHIELD" ? "shield" : (gear.armorCategory ?? "").toLowerCase();
    if (training && !trained.has(training)) return UNTRAINED;
    if (training === "heavy") return scores.str < 13 ? 3 : 0;
    if (training === "light") return scores.dex < 14 && (trained.has("medium") || trained.has("heavy")) ? 1 : 0;
    return 0;
  }
  if (gear.category !== "WEAPON") return 0;
  if (!isTrained(gear, wearer)) return UNTRAINED;
  if (!gear.damageDiceCount) return 2;
  if (small && gear.weaponProperties.includes("HEAVY")) return 2;
  const byDexterity = gear.weaponCombatType === "RANGED" || gear.weaponProperties.includes("FINESSE");
  const byStrength = gear.weaponCombatType !== "RANGED";
  return (scores.dex > scores.str ? byDexterity : byStrength) ? 0 : 1;
}
