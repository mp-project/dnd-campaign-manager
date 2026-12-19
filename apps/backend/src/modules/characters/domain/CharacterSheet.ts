import { ABILITIES, type Ability, SKILL_ABILITIES, SKILLS } from "#core/rules/vocabulary";

type Skill = keyof typeof SKILL_ABILITIES;
import type { StoredOverrides } from "#src/modules/characters/domain/entities/CharactersTable";

/** A proficiency from any source: a code (`athletics`, `light`, `str`) or an asset (a tool item). */
export type SheetProficiency = {
  proficiencyType: "ARMOR" | "WEAPON" | "TOOL" | "SKILL" | "SAVING_THROW" | "LANGUAGE";
  code: string | null;
  assetId: string | null;
  source: string;
};

/** The class levels as the hit points need them, starting class first. */
export type SheetClassLevels = {
  hitDie: string;
  level: number;
  firstLevelHitPoints: number;
  fixedHitPointsPerLevel: number;
  hitPointRolls: readonly number[];
};

/** Passive effects of all applied features, added up (`FeaturesService.evaluateEffects`). */
type SheetTotals = {
  modifiers: Record<string, number>;
  /** Increases of an ability score that stop at a score. */
  cappedModifiers: readonly { stat: string; amount: number; maximumScore: number }[];
  baseValues: Record<string, number>;
  grants: { grantType: string; value: string }[];
  advantages: { mode: "ADVANTAGE" | "DISADVANTAGE"; on: string }[];
};

export type SheetInput = {
  abilities: Record<Ability, number>;
  /** Increases outside the features (a 2024 background's +2/+1). */
  abilityIncreases: Partial<Record<Ability, number>>;
  /** Increases that stop at a score (feats: 20, epic boons 30), after the others. */
  cappedIncreases?: readonly { ability: Ability; amount: number; maximumScore: number }[] | undefined;
  totals: SheetTotals;
  proficiencies: readonly SheetProficiency[];
  /** Skills with expertise (codes). */
  expertise: readonly string[];
  classes: readonly SheetClassLevels[];
  /** The ruleset's proficiency bonus at the character level; null without classes. */
  rulesetProficiencyBonus: number | null;
  /** Walking speed of the species in feet; null without species. */
  walkingSpeed: number | null;
  /** Other movement of the species in feet (or `null`: like walking). */
  movement: readonly { mode: string; distance: number | null }[];
  overrides: StoredOverrides;
  /** Worn armor's armor class (null: none) and the shield's bonus; without them unarmored. */
  armor?: { armorClass: number | null; shieldBonus: number } | undefined;
  /** Feet worn armor takes off the walking speed. */
  speedPenalty?: number | undefined;
};

/** A computed value and what the sheet shows (an override wins). */
type SheetValue = { value: number; computed: number; overridden: boolean };

const valueOf = (computed: number, override: number | undefined): SheetValue => ({
  value: override ?? computed,
  computed,
  overridden: override !== undefined,
});

const modifierOf = (score: number) => Math.floor((score - 10) / 2);
const dieFaces = (die: string) => Number(/(\d+)$/.exec(die)?.[1] ?? 0);

function wholeTotals(totals: SheetInput["totals"]): SheetInput["totals"] {
  const whole = (values: Record<string, number>) =>
    Object.fromEntries(Object.entries(values).map(([key, value]) => [key, Math.floor(value)]));
  return { ...totals, modifiers: whole(totals.modifiers), baseValues: whole(totals.baseValues) };
}

/**
 * The character sheet from what the character is built of. Pure: the service gathers the inputs
 * (resolved species, background, classes and feats, the ruleset's proficiency bonus).
 *
 * - Ability score: base + increases (capped ones up to their score, lower caps first) +
 *   `ability.<x>` modifiers, at least a `BASE_VALUE` for it.
 * - Saving throw: modifier + proficiency bonus if proficient + `save.<x>` and `save.all`.
 * - Skill: modifier + proficiency bonus (twice with expertise) + `check.<ability>` and `skill.<x>`,
 *   without proficiency also the higher of `check.unproficient` and `check.<ability>.unproficient`;
 *   initiative is a dexterity check.
 * - Hit points: the starting class's first-level value, then per further level a roll or the fixed
 *   value, each with the constitution modifier (at least 1 per level), plus `hp.max`.
 * - Armor class: the best of a `BASE_VALUE` `ac`, worn armor (without it: 10 + dexterity modifier or
 *   a `BASE_VALUE` `ac.unarmored`), plus a shield's bonus and `ac`; `ac.armored` only counts in worn
 *   armor, `speed.unarmored` only without it.
 * - Senses: each once, with its longest range.
 */
export function computeSheet(input: SheetInput) {
  const { overrides } = input;
  // Effect amounts are formulas (`level.class / 2`); the sheet's values are whole numbers, rounded
  // down like the rules round.
  const totals = wholeTotals(input.totals);
  const modifiers = totals.modifiers;
  const bonusOf = (...stats: string[]) => stats.reduce((sum, stat) => sum + (modifiers[stat] ?? 0), 0);
  const abilityRows = ABILITIES.map((ability) => {
    const base = input.abilities[ability];
    const capped = totals.cappedModifiers
      .filter((entry) => entry.stat === `ability.${ability}`)
      .map((entry) => ({ ability, amount: Math.floor(entry.amount), maximumScore: entry.maximumScore }));
    const raised = [...(input.cappedIncreases ?? []), ...capped]
      .filter((entry) => entry.ability === ability)
      .sort((a, b) => a.maximumScore - b.maximumScore)
      .reduce(
        (score, entry) => Math.max(score, Math.min(score + entry.amount, entry.maximumScore)),
        base + (input.abilityIncreases[ability] ?? 0),
      );
    const increase = raised - base + (modifiers[`ability.${ability}`] ?? 0);
    const floor = totals.baseValues[`ability.${ability}`];
    const score = Math.min(30, Math.max(base + increase, floor ?? 0));

    return { ability, base, increase, score, modifier: modifierOf(score) };
  });
  const modifier = Object.fromEntries(abilityRows.map((row) => [row.ability, row.modifier])) as Record<Ability, number>;
  const level = input.classes.reduce((sum, entry) => sum + entry.level, 0);
  const proficiencyBonus = valueOf(input.rulesetProficiencyBonus ?? 0, overrides.proficiencyBonus);
  const pb = proficiencyBonus.value;

  const has = (type: SheetProficiency["proficiencyType"], code: string) =>
    input.proficiencies.some((entry) => entry.proficiencyType === type && entry.code === code) ||
    totals.grants.some((grant) => grant.grantType === "PROFICIENCY" && grant.value === `${type.toLowerCase().replace("saving_throw", "save")}.${code}`);

  const savingThrows = ABILITIES.map((ability) => {
    const proficient = has("SAVING_THROW", ability);
    const computed = modifier[ability] + (proficient ? pb : 0) + (modifiers[`save.${ability}`] ?? 0) + (modifiers["save.all"] ?? 0);

    return { ability, proficient, ...valueOf(computed, overrides.savingThrows?.[ability]) };
  });

  const expertise = new Set(input.expertise);
  const skills = SKILLS.map((skill: Skill) => {
    const ability = SKILL_ABILITIES[skill] as Ability;
    const proficiency = expertise.has(skill) ? "EXPERTISE" : has("SKILL", skill) ? "PROFICIENT" : "NONE";
    const computed =
      modifier[ability] +
      (proficiency === "EXPERTISE" ? 2 * pb : proficiency === "PROFICIENT" ? pb : 0) +
      (proficiency === "NONE" ? Math.max(modifiers["check.unproficient"] ?? 0, modifiers[`check.${ability}.unproficient`] ?? 0) : 0) +
      (modifiers[`check.${ability}`] ?? 0) +
      (modifiers[`skill.${skill}`] ?? 0);

    return { skill, ability, proficiency, ...valueOf(computed, overrides.skills?.[skill]) };
  });
  const perception = skills.find((row) => row.skill === "perception");

  let hitPointsComputed = 0;
  let first = true;

  for (const entry of input.classes) {
    let rolls = 0;

    for (let classLevel = 1; classLevel <= entry.level; classLevel += 1) {
      let gained: number;

      if (first) {
        gained = entry.firstLevelHitPoints;
        first = false;
      } else {
        // A roll beyond the class's die (stored before the die changed) counts as its highest face.
        const roll = entry.hitPointRolls[rolls];
        gained = roll === undefined ? entry.fixedHitPointsPerLevel : Math.min(roll, dieFaces(entry.hitDie));
        rolls += 1;
      }

      hitPointsComputed += Math.max(1, gained + modifier.con);
    }
  }

  hitPointsComputed += modifiers["hp.max"] ?? 0;

  const hitDice = new Map<string, number>();
  for (const entry of input.classes) hitDice.set(entry.hitDie, (hitDice.get(entry.hitDie) ?? 0) + entry.level);

  const worn = input.armor?.armorClass ?? null;
  const walking =
    input.walkingSpeed === null
      ? null
      : Math.max(
          0,
          input.walkingSpeed + (modifiers.speed ?? 0) + (worn === null ? (modifiers["speed.unarmored"] ?? 0) : 0) - (input.speedPenalty ?? 0),
        );
  const armorClass =
    Math.max(totals.baseValues.ac ?? 0, worn ?? Math.max(10 + modifier.dex, totals.baseValues["ac.unarmored"] ?? 0)) +
    (input.armor?.shieldBonus ?? 0) +
    (modifiers.ac ?? 0) +
    (worn === null ? 0 : (modifiers["ac.armored"] ?? 0));
  const ranges = new Map<string, number>();
  for (const grant of totals.grants) {
    if (grant.grantType !== "SENSE") continue;
    const [sense = grant.value, range = 0] = grant.value.split(":");
    ranges.set(sense, Math.max(ranges.get(sense) ?? 0, Number(range)));
  }
  const senses = [...ranges].map(([sense, range]) => ({ sense, range }));
  const grantsOf = (type: string) => [...new Set(totals.grants.filter((grant) => grant.grantType === type).map((grant) => grant.value))];
  const proficienciesOf = (type: SheetProficiency["proficiencyType"]) =>
    [
      ...input.proficiencies.filter((entry) => entry.proficiencyType === type),
      ...grantsOf("PROFICIENCY")
        .filter((value) => value.startsWith(`${type.toLowerCase()}.`))
        .map((value) => ({ code: value.slice(type.length + 1), assetId: null })),
    ]
      .filter((entry, index, all) => all.findIndex((other) => other.code === entry.code && other.assetId === entry.assetId) === index)
      .map(({ code, assetId }) => ({ code, assetId }));

  return {
    level,
    abilities: abilityRows,
    proficiencyBonus,
    savingThrows,
    skills,
    passivePerception: valueOf(10 + (perception?.value ?? modifier.wis), overrides.passivePerception),
    initiative: valueOf(modifier.dex + (modifiers["check.dex"] ?? 0) + (modifiers.initiative ?? 0), overrides.initiative),
    armorClass: valueOf(armorClass, overrides.armorClass),
    hitPoints: {
      max: valueOf(Math.max(level > 0 ? 1 : 0, hitPointsComputed), overrides.maxHitPoints),
      hitDice: [...hitDice.entries()]
        .sort((a, b) => dieFaces(b[0]) - dieFaces(a[0]))
        .map(([die, count]) => ({ die, count })),
    },
    speed: {
      walk: walking === null ? null : valueOf(walking, overrides.speed),
      other: input.movement
        .filter((entry) => entry.mode !== "WALK")
        .map((entry) => ({ mode: entry.mode, distance: entry.distance ?? walking })),
    },
    senses,
    /** What effects add to the attacks with weapons, by the kind of weapon. */
    attackBonuses: {
      attack: { MELEE: bonusOf("attack", "attack.melee"), RANGED: bonusOf("attack", "attack.ranged") },
      damage: { MELEE: bonusOf("damage", "damage.melee"), RANGED: bonusOf("damage", "damage.ranged") },
    },
    /** What effects add to the save DC and attack bonus of the character's own spells. */
    spellBonuses: { saveDc: bonusOf("spell.dc"), attack: bonusOf("spell.attack") },
    proficiencies: {
      armor: proficienciesOf("ARMOR"),
      weapons: proficienciesOf("WEAPON"),
      tools: proficienciesOf("TOOL"),
      languages: [...new Set([...proficienciesOf("LANGUAGE").map((entry) => entry.code ?? ""), ...grantsOf("LANGUAGE")])].filter(Boolean),
    },
    defenses: {
      resistances: grantsOf("RESISTANCE"),
      immunities: grantsOf("IMMUNITY"),
      vulnerabilities: grantsOf("VULNERABILITY"),
      conditionImmunities: grantsOf("CONDITION_IMMUNITY"),
    },
    advantages: totals.advantages,
  };
}

export type ComputedSheet = ReturnType<typeof computeSheet>;
