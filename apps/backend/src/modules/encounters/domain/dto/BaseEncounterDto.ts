import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { ENCOUNTER_DIFFICULTIES } from "#core/rules/encounterDifficulty";
import { quantityDto } from "#core/rules/quantity";
import { ABILITIES, CURRENCIES, SKILLS } from "#core/rules/vocabulary";
import { AssetBaseSchema } from "#src/modules/assets/index";
import { ENCOUNTER_SOUNDS_MAX, playlistFieldDto, soundsFieldDto } from "#src/modules/audio/index";
import {
  BATTLEMAP_GRID_COLORS,
  ENCOUNTER_ALIGNMENTS,
  ENCOUNTER_CHALLENGE_NAME_MAX_LENGTH,
  ENCOUNTER_CHALLENGE_NOTE_MAX_LENGTH,
  ENCOUNTER_CHALLENGES_MAX,
  ENCOUNTER_DESCRIPTION_MAX_LENGTH,
  ENCOUNTER_EXPERIENCE_MAX,
  ENCOUNTER_GM_NOTES_MAX_LENGTH,
  ENCOUNTER_MONSTER_COUNT_MAX,
  ENCOUNTER_MONSTERS_MAX,
  ENCOUNTER_NPCS_MAX,
  ENCOUNTER_OUTCOMES,
  ENCOUNTER_PARTY_SIZE_MAX,
  ENCOUNTER_PHASE_NAME_MAX_LENGTH,
  ENCOUNTER_PHASE_TEXT_MAX_LENGTH,
  ENCOUNTER_PHASES_MAX,
  ENCOUNTER_REWARD_ITEMS_MAX,
  ENCOUNTER_REWARD_REPUTATION_MAX,
  ENCOUNTER_REWARD_TEXT_MAX_LENGTH,
  ENCOUNTER_SIDES,
  ENCOUNTER_STATES,
  ENCOUNTER_TRIGGER_TEXT_MAX_LENGTH,
  ENCOUNTER_TRIGGERS,
  ENCOUNTER_TYPES,
} from "#src/modules/encounters/domain/entities/EncountersTable";

const optionalText = (max: number) => z.string().trim().min(1).max(max).nullable();

/** A key a row keeps while it is edited (phases, challenges), unique within its list. */
const rowKeyDto = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/);

const uniqueBy = <T>(key: (item: T) => string, message: string) => [
  (items: T[]) => new Set(items.map(key)).size === items.length,
  { message },
] as const;

/** A step of how the encounter unfolds. */
const EncounterPhaseSchema = z.strictObject({
  key: rowKeyDto,
  name: z.string().trim().min(1).max(ENCOUNTER_PHASE_NAME_MAX_LENGTH),
  text: z.string().trim().max(ENCOUNTER_PHASE_TEXT_MAX_LENGTH),
});

/** A check the group faces: a skill and/or an ability against a difficulty class, or only a note. */
const EncounterChallengeSchema = z.strictObject({
  key: rowKeyDto,
  name: z.string().trim().min(1).max(ENCOUNTER_CHALLENGE_NAME_MAX_LENGTH),
  ability: z.enum(ABILITIES).nullable(),
  skill: z.enum(SKILLS).nullable(),
  /** Difficulty class. */
  dc: z.number().int().min(1).max(40).nullable(),
  note: optionalText(ENCOUNTER_CHALLENGE_NOTE_MAX_LENGTH),
});

const EncounterMonsterSchema = z.strictObject({
  monsterAssetId: uuidDto,
  count: z.number().int().min(1).max(ENCOUNTER_MONSTER_COUNT_MAX),
});

const EncounterNpcSchema = z.strictObject({
  npcAssetId: uuidDto,
  side: z.enum(ENCOUNTER_SIDES),
});

/** A change of the group's reputation, booked when the encounter ends with a victory or defeat. */
const EncounterReputationRewardSchema = z
  .strictObject({
    subjectAssetId: uuidDto,
    victory: z.number().int().min(-100).max(100).refine((value) => value !== 0).nullable(),
    defeat: z.number().int().min(-100).max(100).refine((value) => value !== 0).nullable(),
  })
  .refine((value) => value.victory !== null || value.defeat !== null, {
    message: "A change on victory or on defeat",
  });

/**
 * What the encounter yields: experience from its monsters (`experienceFromMonsters`) or the given
 * `experience`; coins and items as numbers or dice, rolled at the table; reputation per outcome.
 */
export const EncounterRewardsSchema = z.strictObject({
  experienceFromMonsters: z.boolean().default(true),
  experience: z.number().int().min(1).max(ENCOUNTER_EXPERIENCE_MAX).nullable().default(null),
  coins: z
    .array(z.strictObject({ currency: z.enum(CURRENCIES), amount: quantityDto }))
    .max(CURRENCIES.length)
    .refine(...uniqueBy((entry: { currency: string }) => entry.currency, "Each currency once"))
    .default([]),
  items: z
    .array(z.strictObject({ itemAssetId: uuidDto, quantity: quantityDto.default("1") }))
    .max(ENCOUNTER_REWARD_ITEMS_MAX)
    .refine(...uniqueBy((entry: { itemAssetId: string }) => entry.itemAssetId, "Each item once"))
    .default([]),
  /** Anything else, as written. */
  other: optionalText(ENCOUNTER_REWARD_TEXT_MAX_LENGTH).default(null),
  reputation: z
    .array(EncounterReputationRewardSchema)
    .max(ENCOUNTER_REWARD_REPUTATION_MAX)
    .refine(...uniqueBy((entry: { subjectAssetId: string }) => entry.subjectAssetId, "Each subject once"))
    .default([]),
});

/**
 * The grid over the battle map's picture, independent of how it is drawn: one cell is always 5 feet,
 * `cellsAcross` cells span the picture's width, the offsets shift the grid by a fraction of a cell.
 */
export const BattlemapSchema = z.strictObject({
  cellsAcross: z.number().int().min(4).max(200),
  offsetX: z.number().min(0).max(1),
  offsetY: z.number().min(0).max(1),
  showGrid: z.boolean(),
  color: z.enum(BATTLEMAP_GRID_COLORS),
  /** Percent. */
  opacity: z.number().int().min(10).max(100),
});

export const EncounterPhasesSchema = z
  .array(EncounterPhaseSchema)
  .max(ENCOUNTER_PHASES_MAX)
  .refine(...uniqueBy((entry: { key: string }) => entry.key, "Each key once"));

export const EncounterChallengesSchema = z
  .array(EncounterChallengeSchema)
  .max(ENCOUNTER_CHALLENGES_MAX)
  .refine(...uniqueBy((entry: { key: string }) => entry.key, "Each key once"));

export const EncounterMonstersSchema = z
  .array(EncounterMonsterSchema)
  .max(ENCOUNTER_MONSTERS_MAX)
  .refine(...uniqueBy((entry: { monsterAssetId: string }) => entry.monsterAssetId, "Each monster once"));

export const EncounterNpcsSchema = z
  .array(EncounterNpcSchema)
  .max(ENCOUNTER_NPCS_MAX)
  .refine(...uniqueBy((entry: { npcAssetId: string }) => entry.npcAssetId, "Each person once"));

/**
 * All encounter fields with their validation rules, including the asset fields an encounter shows as
 * its own (`name` is the title of the asset). Request and response DTOs derive their fields from this
 * schema via `pick`.
 */
export const EncounterBaseSchema = z.strictObject({
  id: uuidDto,
  assetId: uuidDto,
  campaignId: uuidDto,
  name: AssetBaseSchema.shape.title,
  summary: AssetBaseSchema.shape.summary,
  status: AssetBaseSchema.shape.status,
  type: z.enum(ENCOUNTER_TYPES),
  /** Where the encounter stands in the game; `status` is about the content. */
  state: z.enum(ENCOUNTER_STATES),
  /** Set exactly while `state` is `COMPLETED`. */
  outcome: z.enum(ENCOUNTER_OUTCOMES).nullable(),
  /** A place of the campaign. */
  locationAssetId: uuidDto.nullable(),
  opposingAlignment: z.enum(ENCOUNTER_ALIGNMENTS).nullable(),
  triggerTiming: z.enum(ENCOUNTER_TRIGGERS).nullable(),
  triggerText: optionalText(ENCOUNTER_TRIGGER_TEXT_MAX_LENGTH),
  /** The playlist (its asset) that plays during the encounter; null: none. Never shown to players. */
  playlistAssetId: playlistFieldDto,
  /** Ambience and effects (their assets) at hand during the encounter. Never shown to players. */
  soundAssetIds: soundsFieldDto(ENCOUNTER_SOUNDS_MAX),
  /** Markdown, shown to players; only the rendered `descriptionHtml` of a response is HTML. */
  description: z.string().max(ENCOUNTER_DESCRIPTION_MAX_LENGTH),
  /** Raw text for GMs and editors, never rendered as HTML. */
  gmNotes: optionalText(ENCOUNTER_GM_NOTES_MAX_LENGTH),
  /** Overrides the computed difficulty. */
  difficultyOverride: z.enum(ENCOUNTER_DIFFICULTIES).nullable(),
  /** The group this encounter is planned for, both or neither; null: the campaign's group. */
  partySize: z.number().int().min(1).max(ENCOUNTER_PARTY_SIZE_MAX).nullable(),
  partyLevel: z.number().int().min(1).max(20).nullable(),
  phases: EncounterPhasesSchema,
  challenges: EncounterChallengesSchema,
  monsters: EncounterMonstersSchema,
  npcs: EncounterNpcsSchema,
  rewards: EncounterRewardsSchema,
  battlemap: BattlemapSchema.nullable(),
});

/** The default reward of a new encounter. */
export const EMPTY_ENCOUNTER_REWARDS: EncounterRewardsDto = {
  experienceFromMonsters: true,
  experience: null,
  coins: [],
  items: [],
  other: null,
  reputation: [],
};

export type EncounterRewardsDto = z.infer<typeof EncounterRewardsSchema>;
