import { ABILITIES, SKILL_ABILITIES } from "#core/rules/vocabulary";
import {
  type DerivedStatBlock,
  HIT_POINT_FORMULA,
  type StatBlock,
} from "#src/modules/actors/domain/dto/StatBlockDto";

/** The modifier of an ability score: 10 and 11 give +0, every two points one more. */
export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

/** The average of a hit point formula, rounded down as stat blocks print it (`2d8 + 2` → 11); null if unreadable. */
export function averageHitPoints(formula: string): number | null {
  const match = HIT_POINT_FORMULA.exec(formula.trim());

  if (!match) {
    return null;
  }

  const [, count, faces, sign, bonus] = match;
  const dice = Number(count) * ((Number(faces) + 1) / 2);
  const flat = bonus ? Number(bonus) * (sign === "-" ? -1 : 1) : 0;

  return Math.max(1, Math.floor(dice + flat));
}

const PROFICIENCY_FACTOR = { NONE: 0, HALF: 0.5, PROFICIENT: 1, EXPERTISE: 2 } as const;

/**
 * The values of a stat block that follow from its base values. `proficiencyBonus` is the one of the
 * creature's challenge rating (or level) unless the stat block names its own. Given values (armor
 * class, hit point maximum, initiative, a printed saving throw or skill bonus) win over computed ones.
 */
export function deriveStatBlock(block: StatBlock, context: { proficiencyBonus: number }): DerivedStatBlock {
  const proficiencyBonus = block.combat.proficiencyBonus ?? context.proficiencyBonus;
  const modifierOf = (ability: keyof StatBlock["abilities"]) => abilityModifier(block.abilities[ability].score);
  const abilities = Object.fromEntries(
    ABILITIES.map((ability) => {
      const entry = block.abilities[ability];
      const modifier = modifierOf(ability);

      return [
        ability,
        {
          score: entry.score,
          modifier,
          savingThrow: entry.savingThrowOverride ?? modifier + (entry.savingThrowProficient ? proficiencyBonus : 0),
        },
      ];
    }),
  ) as DerivedStatBlock["abilities"];
  const skills = block.skills.map((entry) => ({
    skill: entry.skill,
    bonus:
      entry.bonusOverride ??
      modifierOf(SKILL_ABILITIES[entry.skill]) + Math.floor(proficiencyBonus * PROFICIENCY_FACTOR[entry.proficiency]),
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
