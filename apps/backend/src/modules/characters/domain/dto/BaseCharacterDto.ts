import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { ALIGNMENTS } from "#core/rules/vocabulary";
import { AssetBaseSchema } from "#src/modules/assets/index";
import {
  AbilityScoresSchema,
  CharacterBackgroundSchema,
  CharacterClassesSchema,
  CharacterFeatsSchema,
  CharacterOverridesSchema,
  CharacterSpeciesSchema,
} from "#src/modules/characters/domain/dto/CharacterBuildDto";
import {
  ABILITY_METHODS,
  CHARACTER_EXPERIENCE_MAX,
  CHARACTER_LONG_TEXT_MAX,
  CHARACTER_SHORT_TEXT_MAX,
  CHARACTER_TEXT_MAX,
} from "#src/modules/characters/domain/entities/CharactersTable";

const optionalText = (max: number) => z.string().trim().min(1).max(max).nullable();

/**
 * All character fields with their validation rules, including the asset fields a character shows
 * as its own (`name` is the title of the asset). Request and response DTOs derive their fields
 * from this schema via `pick`.
 */
export const CharacterBaseSchema = z.strictObject({
  id: uuidDto,
  assetId: uuidDto,
  campaignId: uuidDto,
  name: AssetBaseSchema.shape.title,
  summary: AssetBaseSchema.shape.summary,
  status: AssetBaseSchema.shape.status,
  /** The player the character belongs to (null: not assigned yet). */
  playerId: uuidDto.nullable(),
  abilityMethod: z.enum(ABILITY_METHODS),
  abilities: AbilityScoresSchema,
  species: CharacterSpeciesSchema.nullable(),
  background: CharacterBackgroundSchema.nullable(),
  /** The first class is the starting class. */
  classes: CharacterClassesSchema,
  feats: CharacterFeatsSchema,
  overrides: CharacterOverridesSchema,
  experience: z.number().int().min(0).max(CHARACTER_EXPERIENCE_MAX),
  milestoneLevel: z.number().int().min(1).max(20).nullable(),
  alignment: z.enum(ALIGNMENTS).nullable(),
  age: optionalText(CHARACTER_SHORT_TEXT_MAX),
  height: optionalText(CHARACTER_SHORT_TEXT_MAX),
  weight: optionalText(CHARACTER_SHORT_TEXT_MAX),
  /** Markdown; only the rendered `…Html` of a response is HTML. */
  appearance: optionalText(CHARACTER_TEXT_MAX),
  personality: optionalText(CHARACTER_TEXT_MAX),
  ideals: optionalText(CHARACTER_TEXT_MAX),
  bonds: optionalText(CHARACTER_TEXT_MAX),
  flaws: optionalText(CHARACTER_TEXT_MAX),
  /** Markdown. */
  backstory: optionalText(CHARACTER_LONG_TEXT_MAX),
  /** Raw text for GMs and editors, never rendered as HTML. */
  gmNotes: optionalText(CHARACTER_LONG_TEXT_MAX),
});

