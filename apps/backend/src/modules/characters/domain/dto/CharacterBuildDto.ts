import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { ABILITIES, CREATURE_SIZES, SKILLS } from "#core/rules/vocabulary";
import {
  CHARACTER_CANTRIPS_MAX,
  CHARACTER_CLASSES_MAX,
  CHARACTER_FEATS_MAX,
  CHARACTER_SPELLS_MAX,
} from "#src/modules/characters/domain/entities/CharactersTable";
import { featureKeyDto } from "#src/modules/features/index";

const unique = (ids: readonly string[]) => new Set(ids).size === ids.length;

/** An answer: an option code or an asset id. */
const answerDto = z.string().trim().min(1).max(100);
const answersDto = z.array(answerDto).max(50);
const answersByKeyDto = z.record(featureKeyDto, answersDto);

/** Answers to choices of granted features, by grant key (like the rule modules' resolve routes). */
const featureChoicesDto = z
  .array(z.strictObject({ grantKey: featureKeyDto, choiceKey: featureKeyDto, values: answersDto }))
  .max(100);

/** The six ability scores as rolled or typed, before any increase. */
export const AbilityScoresSchema = z.strictObject(
  Object.fromEntries(ABILITIES.map((ability) => [ability, z.number().int().min(1).max(30)])) as Record<
    (typeof ABILITIES)[number],
    z.ZodNumber
  >,
);

export const CharacterSpeciesSchema = z.strictObject({
  speciesAssetId: uuidDto,
  variantAssetIds: z.array(uuidDto).max(20).default([]),
  /** Null: the species's default size. */
  size: z.enum(CREATURE_SIZES).nullable().default(null),
  choices: featureChoicesDto.default([]),
});

export const CharacterBackgroundSchema = z.strictObject({
  backgroundAssetId: uuidDto,
  /** 2024: +2/+1 or +1/+1/+1 over the abilities the background allows. */
  abilityAllocations: z.partialRecord(z.enum(ABILITIES), z.number().int().min(1).max(3)).default({}),
  proficiencyChoices: z.record(featureKeyDto, z.array(answerDto).max(10)).default({}),
  /** The feat asset per feat grant the background lets the character choose. */
  featChoices: z.record(featureKeyDto, uuidDto).default({}),
  /** Answers of the background feats' own choices, by feat grant key. */
  featFeatChoices: z.record(featureKeyDto, answersByKeyDto).default({}),
  featureChoices: featureChoicesDto.default([]),
});

const CharacterClassSchema = z.strictObject({
  /** Stable within the character, so answers and rolls stay with their class when classes are reordered. */
  key: featureKeyDto,
  classAssetId: uuidDto,
  level: z.number().int().min(1).max(20),
  subclassAssetId: uuidDto.nullable().default(null),
  choices: answersByKeyDto.default({}),
  proficiencyChoices: answersByKeyDto.default({}),
  featureChoices: featureChoicesDto.default([]),
  subclassChoices: answersByKeyDto.default({}),
  subclassFeatureChoices: featureChoicesDto.default([]),
  /** Rolled hit points of levels 2 and up, in order; a level without one takes the fixed value. */
  hitPointRolls: z.array(z.number().int().min(1).max(12)).max(19).default([]),
  /** Cantrips the class's casting knows (spell asset ids). */
  cantrips: z.array(uuidDto).max(CHARACTER_CANTRIPS_MAX).refine(unique, { message: "A cantrip is chosen once" }).default([]),
  /** Spells the class knows, or its spellbook (spell asset ids); casters preparing from the whole list keep none here. */
  spells: z.array(uuidDto).max(CHARACTER_SPELLS_MAX).refine(unique, { message: "A spell is chosen once" }).default([]),
});

const CharacterFeatSchema = z.strictObject({
  key: featureKeyDto,
  featAssetId: uuidDto,
  choices: answersByKeyDto.default({}),
  featureChoices: featureChoicesDto.default([]),
});

/** Values the sheet shows instead of computing them; each is optional. */
export const CharacterOverridesSchema = z.strictObject({
  armorClass: z.number().int().min(0).max(50).optional(),
  maxHitPoints: z.number().int().min(1).max(9_999).optional(),
  initiative: z.number().int().min(-20).max(30).optional(),
  /** Walking speed in feet. */
  speed: z.number().int().min(0).max(500).optional(),
  proficiencyBonus: z.number().int().min(0).max(20).optional(),
  passivePerception: z.number().int().min(0).max(50).optional(),
  savingThrows: z.partialRecord(z.enum(ABILITIES), z.number().int().min(-20).max(30)).optional(),
  skills: z.partialRecord(z.enum(SKILLS), z.number().int().min(-20).max(30)).optional(),
});

const uniqueKeys = (rows: readonly { key: string }[]) => new Set(rows.map((row) => row.key)).size === rows.length;

export const CharacterClassesSchema = z
  .array(CharacterClassSchema)
  .max(CHARACTER_CLASSES_MAX)
  .refine(uniqueKeys, { message: "Class keys must be unique" })
  .refine((rows) => new Set(rows.map((row) => row.classAssetId)).size === rows.length, {
    message: "A class is taken once",
  })
  .refine((rows) => rows.reduce((sum, row) => sum + row.level, 0) <= 20, {
    message: "The levels add up to at most 20",
  });

export const CharacterFeatsSchema = z
  .array(CharacterFeatSchema)
  .max(CHARACTER_FEATS_MAX)
  .refine(uniqueKeys, { message: "Feat keys must be unique" });

