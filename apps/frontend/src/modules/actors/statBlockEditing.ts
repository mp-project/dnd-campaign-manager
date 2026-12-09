/**
 * The stat block in an editor's form (monsters, persons): numbers as typed text, distances in feet
 * as text (`DistanceInput`), the fixed vocabularies (skills, movement modes, senses, damage types,
 * conditions) as one entry per code, so nothing can be listed twice; traits as rows with their key.
 * `statBlockValuesOf` turns the form into the API's parts, `checkStatBlock` mirrors the backend's
 * `StatBlockSchema` at the fields, `changedStatBlockParts` names the parts an update sends (each
 * whole), `liveDerived` computes the values the stat block shows while it is typed.
 */
import { numberOf } from "@/core/ui/formRows";
import {
  ABILITIES,
  CONDITIONS,
  DAMAGE_TYPES,
  LANGUAGES,
  MOVEMENT_MODES,
  SENSES,
  SKILLS,
} from "@/core/rules/vocabulary";

import {
  ATTACK_TYPES,
  type Derived,
  deriveStatBlock,
  HIT_POINT_FORMULA,
  STAT_BLOCK_LIST_MAX,
  STAT_BLOCK_PARTS,
  type StatBlockValues,
  TRAIT_TEXT_MAX,
  type TRAIT_KINDS,
} from "./model";

type Ability = (typeof ABILITIES)[number];
type Skill = (typeof SKILLS)[number];
type Mode = (typeof MOVEMENT_MODES)[number];
type Sense = (typeof SENSES)[number];
type DamageType = (typeof DAMAGE_TYPES)[number];
type Condition = (typeof CONDITIONS)[number];
type TraitKind = (typeof TRAIT_KINDS)[number];
type AttackType = (typeof ATTACK_TYPES)[number];
type Values = StatBlockValues;

export type DamageRow = { key: string; dice: string; faces: string; bonus: string; damageType: DamageType };
export type TraitRow = {
  /** The trait's key (stable, also for rows not stored yet). */
  key: string;
  kind: TraitKind;
  name: string;
  /** Markdown. */
  description: string;
  hasAttack: boolean;
  attack: { type: AttackType; toHit: string; reachFeet: string; rangeFeet: string; longRangeFeet: string; damage: DamageRow[] };
  recharge: string;
  usesPerDay: string;
  legendaryCost: string;
};

export type StatBlockForm = {
  size: Values["size"];
  creatureType: Values["creatureType"];
  creatureSubtype: string;
  /** Empty for none. */
  alignment: string;
  abilities: Record<Ability, { score: string; savingThrowProficient: boolean; savingThrowOverride: string }>;
  /** `proficiency` "NONE" and no override: the skill isn't listed. */
  skills: Record<Skill, { proficiency: "NONE" | "HALF" | "PROFICIENT" | "EXPERTISE"; bonusOverride: string }>;
  /** Empty feet: the creature doesn't move that way. */
  speeds: Record<Mode, { feet: string; hover: boolean }>;
  senses: Record<Sense, { feet: string; note: string }>;
  languages: { entries: { code: string; understandsOnly: boolean }[]; telepathyFeet: string; note: string };
  defenses: {
    /** Empty: no defense against that damage type. */
    damage: Record<DamageType, { type: "" | "RESISTANCE" | "IMMUNITY" | "VULNERABILITY"; note: string }>;
    conditions: Record<Condition, { immune: boolean; note: string }>;
  };
  combat: {
    armorClass: string;
    armorClassNote: string;
    hitPointFormula: string;
    hitPointMaximum: string;
    initiativeBonus: string;
    proficiencyBonus: string;
    legendaryActions: string;
  };
  traits: TraitRow[];
};

const text = (value: number | null) => (value === null ? "" : String(value));
const recordOf = <K extends string, V>(keys: readonly K[], make: (key: K) => V) =>
  Object.fromEntries(keys.map((key) => [key, make(key)])) as Record<K, V>;

/** A stat block's stored parts as form values. */
export function statBlockFormOf(block: Values): StatBlockForm {
  const skill = (key: Skill) => block.skills.find((entry) => entry.skill === key);
  const speed = (mode: Mode) => block.speeds.find((entry) => entry.mode === mode);
  const sense = (type: Sense) => block.senses.find((entry) => entry.type === type);
  const damage = (target: DamageType) =>
    block.defenses.find((entry) => entry.target === target && entry.type !== "CONDITION_IMMUNITY");
  const condition = (target: Condition) =>
    block.defenses.find((entry) => entry.target === target && entry.type === "CONDITION_IMMUNITY");
  return {
    size: block.size,
    creatureType: block.creatureType,
    creatureSubtype: block.creatureSubtype ?? "",
    alignment: block.alignment ?? "",
    abilities: recordOf(ABILITIES, (ability) => ({
      score: String(block.abilities[ability].score),
      savingThrowProficient: block.abilities[ability].savingThrowProficient,
      savingThrowOverride: text(block.abilities[ability].savingThrowOverride),
    })),
    skills: recordOf(SKILLS, (key) => ({ proficiency: skill(key)?.proficiency ?? "NONE", bonusOverride: text(skill(key)?.bonusOverride ?? null) })),
    speeds: recordOf(MOVEMENT_MODES, (mode) => ({ feet: text(speed(mode)?.feet ?? null), hover: speed(mode)?.hover ?? false })),
    senses: recordOf(SENSES, (type) => ({ feet: text(sense(type)?.feet ?? null), note: sense(type)?.note ?? "" })),
    languages: {
      entries: block.languages.entries.map((entry) => ({ code: entry.code, understandsOnly: entry.understandsOnly })),
      telepathyFeet: text(block.languages.telepathyFeet),
      note: block.languages.note ?? "",
    },
    defenses: {
      damage: recordOf(DAMAGE_TYPES, (target) => {
        const entry = damage(target);
        return { type: (entry?.type ?? "") as StatBlockForm["defenses"]["damage"][DamageType]["type"], note: entry?.note ?? "" };
      }),
      conditions: recordOf(CONDITIONS, (target) => ({ immune: !!condition(target), note: condition(target)?.note ?? "" })),
    },
    combat: {
      armorClass: text(block.combat.armorClass),
      armorClassNote: block.combat.armorClassNote ?? "",
      hitPointFormula: block.combat.hitPointFormula ?? "",
      hitPointMaximum: text(block.combat.hitPointMaximum),
      initiativeBonus: text(block.combat.initiativeBonus),
      proficiencyBonus: text(block.combat.proficiencyBonus),
      legendaryActions: text(block.combat.legendaryActions),
    },
    traits: block.traits.map((trait) => ({
      key: trait.key,
      kind: trait.kind,
      name: trait.name,
      description: trait.description,
      hasAttack: trait.attack !== null,
      attack: trait.attack
        ? {
            type: trait.attack.type,
            toHit: String(trait.attack.toHit),
            reachFeet: text(trait.attack.reachFeet),
            rangeFeet: text(trait.attack.rangeFeet),
            longRangeFeet: text(trait.attack.longRangeFeet),
            damage: trait.attack.damage.map((entry, index) => ({
              key: `d${index + 1}`,
              dice: text(entry.dice),
              faces: text(entry.faces),
              bonus: entry.bonus ? String(entry.bonus) : "",
              damageType: entry.damageType,
            })),
          }
        : blankAttack(),
      recharge: trait.recharge ?? "",
      usesPerDay: text(trait.usesPerDay),
      legendaryCost: text(trait.legendaryCost),
    })),
  };
}

/** A new stat block: what the backend gives one without values (medium humanoid, all tens, walking 30 ft). */
export function blankStatBlockForm(): StatBlockForm {
  return statBlockFormOf({
    size: "MEDIUM",
    creatureType: "HUMANOID",
    creatureSubtype: null,
    alignment: null,
    abilities: recordOf(ABILITIES, () => ({ score: 10, savingThrowProficient: false, savingThrowOverride: null })),
    skills: [],
    speeds: [{ mode: "WALK", feet: 30, hover: false }],
    senses: [],
    languages: { entries: [], telepathyFeet: null, note: null },
    defenses: [],
    combat: {
      armorClass: null,
      armorClassNote: null,
      hitPointFormula: null,
      hitPointMaximum: null,
      initiativeBonus: null,
      proficiencyBonus: null,
      legendaryActions: null,
    },
    traits: [],
  });
}

function blankAttack(): TraitRow["attack"] {
  return { type: "MELEE_WEAPON", toHit: "", reachFeet: "5", rangeFeet: "", longRangeFeet: "", damage: [blankDamage("d1")] };
}

export function blankDamage(key: string): DamageRow {
  return { key, dice: "1", faces: "6", bonus: "", damageType: "SLASHING" };
}

/** A new trait or action of the kind; its key is not used by the others. */
export function blankTrait(kind: TraitKind, rows: readonly TraitRow[]): TraitRow {
  const used = new Set(rows.map((row) => row.key));
  let index = rows.length + 1;
  while (used.has(`trait-${index}`)) index += 1;
  return {
    key: `trait-${index}`,
    kind,
    name: "",
    description: "",
    hasAttack: false,
    attack: blankAttack(),
    recharge: "",
    usesPerDay: "",
    legendaryCost: kind === "LEGENDARY" ? "1" : "",
  };
}

const trimmed = (value: string) => value.trim() || null;
/** A whole number, null when empty, NaN for anything else (refused by `checkStatBlock`). */
function wholeOf(value: string): number | null {
  const number = numberOf(value.replace("+", "").replace("−", "-"));
  return number === null || Number.isInteger(number) ? number : Number.NaN;
}
const ownWhole = (value: string, fallback: number) => wholeOf(value) ?? fallback;

/** The form's stat block as the API takes it (numbers that aren't whole stay NaN; `checkStatBlock` refuses them). */
export function statBlockValuesOf(form: StatBlockForm): Values {
  const orderedModes = [...MOVEMENT_MODES].sort((left, right) => Number(right === "WALK") - Number(left === "WALK"));
  return {
    size: form.size,
    creatureType: form.creatureType,
    creatureSubtype: trimmed(form.creatureSubtype),
    alignment: (form.alignment || null) as Values["alignment"],
    abilities: recordOf(ABILITIES, (ability) => ({
      score: ownWhole(form.abilities[ability].score, Number.NaN),
      savingThrowProficient: form.abilities[ability].savingThrowProficient,
      savingThrowOverride: wholeOf(form.abilities[ability].savingThrowOverride),
    })),
    skills: SKILLS.filter((skill) => form.skills[skill].proficiency !== "NONE" || form.skills[skill].bonusOverride.trim() !== "").map(
      (skill) => ({ skill, proficiency: form.skills[skill].proficiency, bonusOverride: wholeOf(form.skills[skill].bonusOverride) }),
    ),
    speeds: orderedModes
      .filter((mode) => form.speeds[mode].feet.trim() !== "")
      .map((mode) => ({ mode, feet: ownWhole(form.speeds[mode].feet, 0), hover: mode === "FLY" && form.speeds[mode].hover })),
    senses: SENSES.filter((type) => form.senses[type].feet.trim() !== "").map((type) => ({
      type,
      feet: ownWhole(form.senses[type].feet, 0),
      note: trimmed(form.senses[type].note),
    })),
    languages: {
      entries: form.languages.entries.map((entry) => ({ code: entry.code, understandsOnly: entry.understandsOnly })),
      telepathyFeet: wholeOf(form.languages.telepathyFeet),
      note: trimmed(form.languages.note),
    },
    defenses: [
      ...DAMAGE_TYPES.flatMap((target) => {
        const entry = form.defenses.damage[target];
        return entry.type ? [{ type: entry.type, target, note: trimmed(entry.note) }] : [];
      }),
      ...CONDITIONS.filter((target) => form.defenses.conditions[target].immune).map((target) => ({
        type: "CONDITION_IMMUNITY" as const,
        target,
        note: trimmed(form.defenses.conditions[target].note),
      })),
    ],
    combat: {
      armorClass: wholeOf(form.combat.armorClass),
      armorClassNote: trimmed(form.combat.armorClassNote),
      hitPointFormula: trimmed(form.combat.hitPointFormula.replace(/[wW]/, "d")),
      hitPointMaximum: wholeOf(form.combat.hitPointMaximum),
      initiativeBonus: wholeOf(form.combat.initiativeBonus),
      proficiencyBonus: wholeOf(form.combat.proficiencyBonus),
      legendaryActions: wholeOf(form.combat.legendaryActions),
    },
    traits: form.traits.map((row) => {
      const melee = row.attack.type.startsWith("MELEE");
      return {
        key: row.key,
        kind: row.kind,
        name: row.name.trim(),
        description: row.description.trim(),
        // Traits make no attacks; an action's attack takes the distance its type uses.
        attack:
          row.hasAttack && row.kind !== "TRAIT"
            ? {
                type: row.attack.type,
                toHit: ownWhole(row.attack.toHit, Number.NaN),
                reachFeet: melee ? wholeOf(row.attack.reachFeet) : null,
                rangeFeet: melee ? null : wholeOf(row.attack.rangeFeet),
                longRangeFeet: melee ? null : wholeOf(row.attack.longRangeFeet),
                damage: row.attack.damage.map((entry) => {
                  const dice = wholeOf(entry.dice);
                  return {
                    dice,
                    faces: dice === null ? null : (wholeOf(entry.faces) as 4 | 6 | 8 | 10 | 12 | 20 | null),
                    bonus: wholeOf(entry.bonus) ?? 0,
                    damageType: entry.damageType,
                  };
                }),
              }
            : null,
        recharge: trimmed(row.recharge.replace("–", "-")),
        usesPerDay: wholeOf(row.usesPerDay),
        legendaryCost: row.kind === "LEGENDARY" ? wholeOf(row.legendaryCost) : null,
      };
    }),
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The parts an update sends: those whose values differ from what the form started from, each whole. */
export function changedStatBlockParts(form: StatBlockForm, base: StatBlockForm): Partial<Values> {
  const next = statBlockValuesOf(form);
  const before = statBlockValuesOf(base);
  return Object.fromEntries(STAT_BLOCK_PARTS.filter((part) => !same(next[part], before[part])).map((part) => [part, next[part]]));
}

/** An issue at a field of the stat block: `actors.editor.errors.<key>`, the path names the field. */
export type StatBlockIssue = { key: string; params?: Record<string, number> };

const between = (value: number | null, min: number, max: number) =>
  value === null || (Number.isInteger(value) && value >= min && value <= max);
const DIE_FACES = new Set([4, 6, 8, 10, 12, 20]);

/**
 * The backend's rules for a stat block (`StatBlockSchema`), as issues by field path: `abilities.str.score`,
 * `speeds.FLY`, `combat.hitPointFormula`, `traits.<key>.name`, `traits.<key>.attack.damage.<n>` …
 */
export function checkStatBlock(form: StatBlockForm): Map<string, StatBlockIssue> {
  const issues = new Map<string, StatBlockIssue>();
  const values = statBlockValuesOf(form);
  const set = (path: string, issue: StatBlockIssue | null) => {
    if (issue && !issues.has(path)) issues.set(path, issue);
  };
  const range = (path: string, value: number | null, min: number, max: number) =>
    set(path, between(value, min, max) ? null : { key: "range", params: { min, max } });

  if ((values.creatureSubtype ?? "").length > 80) set("creatureSubtype", { key: "tooLong", params: { max: 80 } });
  for (const ability of ABILITIES) {
    const entry = values.abilities[ability];
    set(`abilities.${ability}.score`, Number.isNaN(entry.score) ? { key: "range", params: { min: 1, max: 30 } } : null);
    range(`abilities.${ability}.score`, entry.score, 1, 30);
    range(`abilities.${ability}.savingThrowOverride`, entry.savingThrowOverride, -20, 50);
  }
  for (const entry of values.skills) range(`skills.${entry.skill}`, entry.bonusOverride, -20, 50);
  for (const entry of values.speeds) range(`speeds.${entry.mode}`, entry.feet, 0, 1_000);
  for (const entry of values.senses) {
    range(`senses.${entry.type}`, entry.feet, 0, 10_000);
    if ((entry.note ?? "").length > 300) set(`senses.${entry.type}`, { key: "tooLong", params: { max: 300 } });
  }
  range("languages.telepathyFeet", values.languages.telepathyFeet, 0, 10_000);
  if ((values.languages.note ?? "").length > 300) set("languages.note", { key: "tooLong", params: { max: 300 } });
  for (const entry of values.defenses) {
    if ((entry.note ?? "").length > 300) set(`defenses.${entry.target}`, { key: "tooLong", params: { max: 300 } });
  }

  const combat = values.combat;
  range("combat.armorClass", combat.armorClass, 0, 50);
  if ((combat.armorClassNote ?? "").length > 160) set("combat.armorClassNote", { key: "tooLong", params: { max: 160 } });
  if (combat.hitPointFormula && !HIT_POINT_FORMULA.test(combat.hitPointFormula)) set("combat.hitPointFormula", { key: "hitPointFormula" });
  range("combat.hitPointMaximum", combat.hitPointMaximum, 1, 10_000);
  range("combat.initiativeBonus", combat.initiativeBonus, -20, 50);
  range("combat.proficiencyBonus", combat.proficiencyBonus, 0, 20);
  range("combat.legendaryActions", combat.legendaryActions, 1, 10);

  if (values.traits.length > STAT_BLOCK_LIST_MAX) set("traits", { key: "tooMany", params: { max: STAT_BLOCK_LIST_MAX } });
  for (const trait of values.traits) {
    const at = (field: string) => `traits.${trait.key}.${field}`;
    set(at("name"), trait.name ? (trait.name.length > 160 ? { key: "tooLong", params: { max: 160 } } : null) : { key: "nameRequired" });
    if (trait.description.length > TRAIT_TEXT_MAX) set(at("description"), { key: "tooLong", params: { max: TRAIT_TEXT_MAX } });
    if (trait.recharge && !/^[1-6](?:-6)?$/.test(trait.recharge)) set(at("recharge"), { key: "recharge" });
    range(at("usesPerDay"), trait.usesPerDay, 1, 20);
    range(at("legendaryCost"), trait.legendaryCost, 1, 5);
    const attack = trait.attack;
    if (!attack) continue;
    set(at("attack.toHit"), Number.isNaN(attack.toHit) ? { key: "required" } : null);
    range(at("attack.toHit"), attack.toHit, -20, 50);
    if (attack.type.startsWith("MELEE")) {
      set(at("attack.reachFeet"), attack.reachFeet === null ? { key: "reachRequired" } : null);
      range(at("attack.reachFeet"), attack.reachFeet, 0, 10_000);
    } else {
      set(at("attack.rangeFeet"), attack.rangeFeet === null ? { key: "rangeRequired" } : null);
      range(at("attack.rangeFeet"), attack.rangeFeet, 0, 10_000);
      range(at("attack.longRangeFeet"), attack.longRangeFeet, 0, 10_000);
      if (attack.longRangeFeet !== null && attack.rangeFeet !== null && attack.longRangeFeet < attack.rangeFeet) {
        set(at("attack.longRangeFeet"), { key: "longRange" });
      }
    }
    if (attack.damage.length === 0) set(at("attack.damage"), { key: "damageRequired" });
    if (attack.damage.length > 4) set(at("attack.damage"), { key: "tooMany", params: { max: 4 } });
    attack.damage.forEach((entry, index) => {
      const path = at(`attack.damage.${index}`);
      range(path, entry.dice, 1, 100);
      if (entry.dice !== null && (entry.faces === null || !DIE_FACES.has(entry.faces))) set(path, { key: "dice" });
      range(path, entry.bonus, -20, 500);
    });
  }
  return issues;
}

/** The proficiency bonus of a level (`ceil(level / 4) + 1`); 2 below level 1. */
export function proficiencyBonusOfLevel(level: number): number {
  return level >= 1 ? Math.ceil(level / 4) + 1 : 2;
}

/** The values the stat block shows while it is typed (unreadable numbers count as their default). */
export function liveDerived(form: StatBlockForm, proficiencyBonus: number): Derived {
  const values = statBlockValuesOf(form);
  const valid = (value: number | null) => (value === null || Number.isNaN(value) ? null : value);
  return deriveStatBlock(
    {
      abilities: recordOf(ABILITIES, (ability) => ({
        score: valid(values.abilities[ability].score) ?? 10,
        savingThrowProficient: values.abilities[ability].savingThrowProficient,
        savingThrowOverride: valid(values.abilities[ability].savingThrowOverride),
      })),
      skills: values.skills.map((entry) => ({ ...entry, bonusOverride: valid(entry.bonusOverride) })),
      combat: {
        ...values.combat,
        armorClass: valid(values.combat.armorClass),
        hitPointMaximum: valid(values.combat.hitPointMaximum),
        hitPointFormula: values.combat.hitPointFormula && HIT_POINT_FORMULA.test(values.combat.hitPointFormula) ? values.combat.hitPointFormula : null,
        initiativeBonus: valid(values.combat.initiativeBonus),
        proficiencyBonus: valid(values.combat.proficiencyBonus),
      },
    },
    { proficiencyBonus },
  );
}

/**
 * The form's path of a stat block field the API names (`rest`: its path after `statBlock`), traits by
 * their row key: `["traits", "2", "attack", "toHit"]` → `traits.<key>.attack.toHit`.
 */
export function statBlockPathOf(rest: readonly string[], form: StatBlockForm): string | null {
  const [part, index, ...field] = rest;
  if (!part) return null;
  if (part === "traits" && index !== undefined) {
    const row = form.traits[Number(index)];
    return row ? `traits.${row.key}.${field[0] === "attack" ? `attack.${field[1] ?? "toHit"}` : (field[0] ?? "name")}` : "traits";
  }
  return index ? `${part}.${index}` : part;
}

/** Languages the form names that the app doesn't know (stored by an import), kept as they are. */
export function unknownLanguages(form: StatBlockForm): string[] {
  return form.languages.entries.map((entry) => entry.code).filter((code) => !(LANGUAGES as readonly string[]).includes(code));
}
