import { z } from "zod";

import {
  ABILITIES,
  type Ability,
  ALIGNMENTS,
  CONDITIONS,
  CREATURE_SIZES,
  CREATURE_TYPES,
  DAMAGE_TYPES,
  MOVEMENT_MODES,
  SENSES,
  SKILLS,
} from "#core/rules/vocabulary";

/**
 * The stat block of a creature, one schema per area (each stored as one jsonb part of the actor).
 * Only base values: modifiers, saving throws, skill bonuses, passive perception and, unless given,
 * armor class, hit points and initiative are computed (`deriveStatBlock`). A value that replaces a
 * computed one (a printed saving throw, a fixed hit point maximum) is an override. Rules within an
 * area (unique entries, fields that belong together) are checked here.
 */

const STAT_BLOCK_LIST_MAX = 40;
const STAT_BLOCK_TRAIT_TEXT_MAX_LENGTH = 5_000;
const SKILL_PROFICIENCIES = ["NONE", "HALF", "PROFICIENT", "EXPERTISE"] as const;
const DEFENSE_TYPES = ["RESISTANCE", "IMMUNITY", "VULNERABILITY", "CONDITION_IMMUNITY"] as const;
/** Traits and the kinds of actions, in the order a stat block prints them. */
const TRAIT_KINDS = ["TRAIT", "ACTION", "BONUS_ACTION", "REACTION", "LEGENDARY", "LAIR"] as const;
const ATTACK_TYPES = ["MELEE_WEAPON", "RANGED_WEAPON", "MELEE_SPELL", "RANGED_SPELL"] as const;
const DAMAGE_DIE_FACES = [4, 6, 8, 10, 12, 20] as const;

/** Dice as written in a stat block: `7d8`, `7d8 + 14`, `2d6 - 1`. */
export const HIT_POINT_FORMULA = /^(\d{1,3})d(4|6|8|10|12|20)(?:\s*([+-])\s*(\d{1,4}))?$/;

const labelDto = z.string().trim().min(1).max(160);
const noteDto = z.string().trim().min(1).max(300).nullable().default(null);
const bonusDto = z.number().int().min(-20).max(50);
const feetDto = z.number().int().min(0).max(10_000);
const keyDto = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/, { message: "Keys use a-z, 0-9, hyphens and underscores" });
/** A language code (`elvish`, `deep-speech`) or one of the world (`old-elaran`). */
const codeDto = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { message: "Codes use a-z, 0-9 and single hyphens" });

function uniqueList<T extends z.ZodType>(item: T, keyOf: (entry: z.infer<T>) => string, message: string) {
  return z
    .array(item)
    .max(STAT_BLOCK_LIST_MAX)
    .refine((entries) => new Set(entries.map(keyOf)).size === entries.length, { message });
}

// ---------------------------------------------------------------------------
// Abilities and skills
// ---------------------------------------------------------------------------

/** One ability: its score and whether the creature is proficient in its saving throw (or a printed bonus). */
const AbilityEntrySchema = z.strictObject({
  score: z.number().int().min(1).max(30),
  savingThrowProficient: z.boolean().default(false),
  /** Replaces the computed saving throw, e.g. as a printed stat block names it. */
  savingThrowOverride: bonusDto.nullable().default(null),
});

const AbilitiesSchema = z.strictObject(
  Object.fromEntries(ABILITIES.map((ability) => [ability, AbilityEntrySchema])) as Record<
    Ability,
    typeof AbilityEntrySchema
  >,
);

/** A skill the creature is trained in; `bonusOverride` replaces the computed bonus. */
const SkillEntrySchema = z.strictObject({
  skill: z.enum(SKILLS),
  proficiency: z.enum(SKILL_PROFICIENCIES).default("PROFICIENT"),
  bonusOverride: bonusDto.nullable().default(null),
});

// ---------------------------------------------------------------------------
// Movement, senses, languages, defenses
// ---------------------------------------------------------------------------

const SpeedEntrySchema = z
  .strictObject({
    mode: z.enum(MOVEMENT_MODES),
    feet: z.number().int().min(0).max(1_000),
    hover: z.boolean().default(false),
  })
  .refine((entry) => !entry.hover || entry.mode === "FLY", {
    message: "Only a flying speed can hover",
    path: ["hover"],
  });

const SenseEntrySchema = z.strictObject({
  type: z.enum(SENSES),
  feet: feetDto,
  /** E.g. "blind beyond this radius". */
  note: noteDto,
});

const LanguageEntrySchema = z.strictObject({
  code: codeDto,
  /** Understands the language but can't speak it. */
  understandsOnly: z.boolean().default(false),
});

const LanguagesSchema = z.strictObject({
  entries: uniqueList(LanguageEntrySchema, (entry) => entry.code, "Each language once").default([]),
  telepathyFeet: feetDto.nullable().default(null),
  /** E.g. "the languages it knew in life". */
  note: noteDto,
});

/** Damage types for resistances, immunities and vulnerabilities, conditions for condition immunities. */
const DefenseEntrySchema = z
  .strictObject({
    type: z.enum(DEFENSE_TYPES),
    target: z.string().trim().min(1).max(40),
    /** E.g. "from nonmagical attacks". */
    note: noteDto,
  })
  .superRefine((entry, ctx) => {
    const allowed: readonly string[] = entry.type === "CONDITION_IMMUNITY" ? CONDITIONS : DAMAGE_TYPES;

    if (!allowed.includes(entry.target)) {
      ctx.addIssue({ code: "custom", path: ["target"], message: `Expected one of ${allowed.join(", ")}` });
    }
  });

// ---------------------------------------------------------------------------
// Combat values
// ---------------------------------------------------------------------------

/**
 * Armor class (else 10 + Dexterity), hit points (else the average of the formula), initiative bonus
 * (else Dexterity) and the proficiency bonus (else the one of the challenge rating or level) as the
 * stat block gives them.
 */
const CombatSchema = z.strictObject({
  armorClass: z.number().int().min(0).max(50).nullable().default(null),
  /** E.g. "natural armor" or "chain mail, shield". */
  armorClassNote: z.string().trim().min(1).max(160).nullable().default(null),
  hitPointFormula: z
    .string()
    .trim()
    .regex(HIT_POINT_FORMULA, { message: "Use a formula like 7d8 + 14" })
    .nullable()
    .default(null),
  hitPointMaximum: z.number().int().min(1).max(10_000).nullable().default(null),
  initiativeBonus: bonusDto.nullable().default(null),
  proficiencyBonus: z.number().int().min(0).max(20).nullable().default(null),
  /** Legendary actions per round. */
  legendaryActions: z.number().int().min(1).max(10).nullable().default(null),
});

// ---------------------------------------------------------------------------
// Traits and actions
// ---------------------------------------------------------------------------

const AttackDamageSchema = z.strictObject({
  dice: z.number().int().min(1).max(100).nullable().default(null),
  faces: z.literal(DAMAGE_DIE_FACES).nullable().default(null),
  bonus: z.number().int().min(-20).max(500).default(0),
  damageType: z.enum(DAMAGE_TYPES),
}).refine((damage) => (damage.dice === null) === (damage.faces === null), {
  message: "Dice need a count and faces",
  path: ["faces"],
});

const AttackSchema = z
  .strictObject({
    type: z.enum(ATTACK_TYPES),
    toHit: bonusDto,
    reachFeet: feetDto.nullable().default(null),
    rangeFeet: feetDto.nullable().default(null),
    longRangeFeet: feetDto.nullable().default(null),
    damage: z.array(AttackDamageSchema).min(1).max(4),
  })
  .superRefine((attack, ctx) => {
    const melee = attack.type.startsWith("MELEE");

    if (melee && attack.reachFeet === null) {
      ctx.addIssue({ code: "custom", path: ["reachFeet"], message: "A melee attack needs a reach" });
    }

    if (!melee && attack.rangeFeet === null) {
      ctx.addIssue({ code: "custom", path: ["rangeFeet"], message: "A ranged attack needs a range" });
    }

    if (attack.longRangeFeet !== null && (attack.rangeFeet === null || attack.longRangeFeet < attack.rangeFeet)) {
      ctx.addIssue({ code: "custom", path: ["longRangeFeet"], message: "The long range is not below the range" });
    }
  });

/** A trait or an action of the stat block, such as "Pack Tactics" or "Bite". */
const TraitEntrySchema = z
  .strictObject({
    key: keyDto,
    kind: z.enum(TRAIT_KINDS),
    name: labelDto,
    /** Markdown, rendered on reading. */
    description: z.string().trim().max(STAT_BLOCK_TRAIT_TEXT_MAX_LENGTH).default(""),
    attack: AttackSchema.nullable().default(null),
    /** E.g. `5-6` for "Recharge 5–6", `6` for "Recharge 6". */
    recharge: z
      .string()
      .trim()
      .regex(/^[1-6](?:-6)?$/, { message: "Use 6 or a range such as 5-6" })
      .nullable()
      .default(null),
    usesPerDay: z.number().int().min(1).max(20).nullable().default(null),
    /** What a legendary action costs. */
    legendaryCost: z.number().int().min(1).max(5).nullable().default(null),
  })
  .superRefine((entry, ctx) => {
    if (entry.legendaryCost !== null && entry.kind !== "LEGENDARY") {
      ctx.addIssue({ code: "custom", path: ["legendaryCost"], message: "Only legendary actions have a cost" });
    }

    if (entry.attack !== null && entry.kind === "TRAIT") {
      ctx.addIssue({ code: "custom", path: ["attack"], message: "Traits make no attacks; use an action" });
    }
  });

// ---------------------------------------------------------------------------
// The whole stat block
// ---------------------------------------------------------------------------

/** Every part of a stat block, with the values a new one takes for what it doesn't send. */
export const StatBlockSchema = z.strictObject({
  size: z.enum(CREATURE_SIZES).default("MEDIUM"),
  creatureType: z.enum(CREATURE_TYPES).default("HUMANOID"),
  creatureSubtype: z.string().trim().min(1).max(80).nullable().default(null),
  alignment: z.enum(ALIGNMENTS).nullable().default(null),
  // `prefault`: the value goes through the schema, which fills in the rest.
  abilities: AbilitiesSchema.prefault(
    Object.fromEntries(ABILITIES.map((ability) => [ability, { score: 10 }])) as z.input<typeof AbilitiesSchema>,
  ),
  skills: uniqueList(SkillEntrySchema, (entry) => entry.skill, "Each skill once").default([]),
  speeds: uniqueList(SpeedEntrySchema, (entry) => entry.mode, "Each movement mode once").default([
    { mode: "WALK", feet: 30, hover: false },
  ]),
  senses: uniqueList(SenseEntrySchema, (entry) => entry.type, "Each sense once").default([]),
  languages: LanguagesSchema.prefault({}),
  defenses: uniqueList(DefenseEntrySchema, (entry) => `${entry.type}:${entry.target}`, "Each defense once").default(
    [],
  ),
  combat: CombatSchema.prefault({}),
  traits: uniqueList(TraitEntrySchema, (entry) => entry.key, "Each trait key once").default([]),
});

export type StatBlockInput = z.input<typeof StatBlockSchema>;
export type StatBlock = z.infer<typeof StatBlockSchema>;
type StatBlockPart = keyof StatBlock;
export const STAT_BLOCK_PARTS = Object.keys(StatBlockSchema.shape) as StatBlockPart[];

/**
 * A change of a stat block: the parts that change, each whole; `expectedVersion` is the actor's.
 * Parts not sent stay as they are (no defaults, unlike a new stat block).
 */
export const StatBlockChangeSchema = z.strictObject({
  ...(Object.fromEntries(
    Object.entries(StatBlockSchema.shape).map(([part, schema]) => [part, schema.unwrap().optional()]),
  ) as { [K in StatBlockPart]: z.ZodOptional<ReturnType<(typeof StatBlockSchema.shape)[K]["unwrap"]>> }),
  expectedVersion: z.number().int().positive(),
});
export type StatBlockChange = z.infer<typeof StatBlockChangeSchema>;

// ---------------------------------------------------------------------------
// Computed values
// ---------------------------------------------------------------------------

const derivedAbilitySchema = z.strictObject({
  score: z.number().int(),
  modifier: z.number().int(),
  savingThrow: z.number().int(),
});

/** What follows from the base values; never stored. */
const DerivedStatBlockSchema = z.strictObject({
  proficiencyBonus: z.number().int(),
  armorClass: z.number().int(),
  /** Null without a formula or a maximum. */
  hitPoints: z.number().int().nullable(),
  initiative: z.number().int(),
  passivePerception: z.number().int(),
  abilities: z.strictObject(
    Object.fromEntries(ABILITIES.map((ability) => [ability, derivedAbilitySchema])) as Record<
      Ability,
      typeof derivedAbilitySchema
    >,
  ),
  skills: z.array(z.strictObject({ skill: z.enum(SKILLS), bonus: z.number().int() })),
});
export type DerivedStatBlock = z.infer<typeof DerivedStatBlockSchema>;

/** A trait as answers carry it, with its description rendered from Markdown. */
export const ResponseTraitSchema = TraitEntrySchema.and(z.strictObject({ descriptionHtml: z.string() }));

/**
 * A stat block as answers carry it: the stored parts (traits with rendered descriptions), the
 * computed values and the actor's version.
 */
export const ResponseStatBlockSchema = StatBlockSchema.extend({
  traits: z.array(ResponseTraitSchema),
  version: z.number().int().positive(),
  derived: DerivedStatBlockSchema,
});
export type ResponseTraitDto = z.infer<typeof ResponseTraitSchema>;
export type ResponseStatBlockDto = z.infer<typeof ResponseStatBlockSchema>;
