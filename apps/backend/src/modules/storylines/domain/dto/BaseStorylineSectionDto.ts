import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { AssetBaseSchema } from "#src/modules/assets/index";
import { AMBIENCE_FIELD_MAX, playlistFieldDto, soundsFieldDto } from "#src/modules/audio/index";
import { optionalText, rowKeyDto, uniqueBy } from "#src/modules/storylines/domain/dto/StorylineRowDto";
import {
  BoundedStorylineConditionSchema,
  STORYLINE_QUEST_STATES,
} from "#src/modules/storylines/domain/StorylineCondition";
import {
  STORYLINE_DESCRIPTION_MAX_LENGTH,
  STORYLINE_EFFECT_NOTE_MAX_LENGTH,
  STORYLINE_END_KINDS,
  STORYLINE_GM_NOTES_MAX_LENGTH,
  STORYLINE_OUTCOME_LABEL_MAX_LENGTH,
  STORYLINE_SECTION_EFFECTS_MAX,
  STORYLINE_SECTION_KINDS,
  STORYLINE_SECTION_OUTCOMES_MAX,
  STORYLINE_SECTION_STEPS_MAX,
  STORYLINE_SECTION_TEXT_MAX_LENGTH,
  STORYLINE_STEP_DESCRIPTION_MAX_LENGTH,
  STORYLINE_STEP_DURATION_MAX,
  STORYLINE_STEP_TITLE_MAX_LENGTH,
  STORYLINE_STEP_TYPES,
  STORYLINE_SECTION_VARIANTS_MAX,
  STORYLINE_VARIANT_LABEL_MAX_LENGTH,
} from "#src/modules/storylines/domain/entities/StorylinesTable";

/** What the group can do in a scene (bribe, persuade, fight); connections start from outcomes. */
const StorylineOutcomeSchema = z.strictObject({
  key: rowKeyDto,
  label: z.string().trim().min(1).max(STORYLINE_OUTCOME_LABEL_MAX_LENGTH),
});

/** A step of how a scene unfolds, with where, whom and which encounter it is about. */
const StorylineStepSchema = z.strictObject({
  key: rowKeyDto,
  title: z.string().trim().min(1).max(STORYLINE_STEP_TITLE_MAX_LENGTH),
  type: z.enum(STORYLINE_STEP_TYPES),
  durationMinutes: z.number().int().min(1).max(STORYLINE_STEP_DURATION_MAX).nullable(),
  /** Raw text. */
  description: z.string().trim().max(STORYLINE_STEP_DESCRIPTION_MAX_LENGTH),
  locationAssetId: uuidDto.nullable(),
  npcAssetId: uuidDto.nullable(),
  encounterAssetId: uuidDto.nullable(),
});

/** What every effect has: at which outcome of the scene it should follow (null: at every one) and a note. */
const effectBase = {
  key: rowKeyDto,
  outcomeKey: rowKeyDto.nullable(),
  note: optionalText(STORYLINE_EFFECT_NOTE_MAX_LENGTH),
};

/**
 * What should follow when the scene ends (with an outcome): a story flag set or unset, a quest moved
 * to a state, the group's reputation with a faction, person or place changed, an item handed out.
 * Only suggestions for now; nobody applies them until the game table does.
 */
const StorylineEffectSchema = z.discriminatedUnion("type", [
  z.strictObject({ ...effectBase, type: z.literal("FLAG"), flagId: uuidDto, set: z.boolean() }),
  z.strictObject({
    ...effectBase,
    type: z.literal("QUEST_STATE"),
    questAssetId: uuidDto,
    state: z.enum(STORYLINE_QUEST_STATES),
  }),
  z.strictObject({
    ...effectBase,
    type: z.literal("REPUTATION"),
    subjectAssetId: uuidDto,
    delta: z
      .number()
      .int()
      .min(-100)
      .max(100)
      .refine((value) => value !== 0, { message: "A change changes something" }),
  }),
  z.strictObject({
    ...effectBase,
    type: z.literal("ITEM"),
    itemAssetId: uuidDto,
    quantity: z.number().int().min(1).max(999),
  }),
]);

export const StorylineOutcomesSchema = z
  .array(StorylineOutcomeSchema)
  .max(STORYLINE_SECTION_OUTCOMES_MAX)
  .refine(...uniqueBy((entry: { key: string }) => entry.key, "Each key once"));

export const StorylineStepsSchema = z
  .array(StorylineStepSchema)
  .max(STORYLINE_SECTION_STEPS_MAX)
  .refine(...uniqueBy((entry: { key: string }) => entry.key, "Each key once"));

export const StorylineEffectsSchema = z
  .array(StorylineEffectSchema)
  .max(STORYLINE_SECTION_EFFECTS_MAX)
  .refine(...uniqueBy((entry: { key: string }) => entry.key, "Each key once"));

/**
 * How the scene looks when its condition holds (and no variant before it does): each text or the
 * steps it has of its own; null: like the scene. Outcomes, ways and effects are the scene's for every
 * variant. A variant without condition never counts at the table until one is set.
 */
const StorylineVariantSchema = z.strictObject({
  key: rowKeyDto,
  label: z.string().trim().min(1).max(STORYLINE_VARIANT_LABEL_MAX_LENGTH),
  condition: BoundedStorylineConditionSchema.nullable(),
  /** Markdown. */
  readAloud: z.string().max(STORYLINE_SECTION_TEXT_MAX_LENGTH).nullable(),
  /** Markdown. */
  description: z.string().max(STORYLINE_DESCRIPTION_MAX_LENGTH).nullable(),
  /** Raw text, never rendered as HTML. */
  gmNotes: z.string().trim().max(STORYLINE_GM_NOTES_MAX_LENGTH).nullable(),
  steps: StorylineStepsSchema.nullable(),
});

export const StorylineVariantsSchema = z
  .array(StorylineVariantSchema)
  .max(STORYLINE_SECTION_VARIANTS_MAX)
  .refine(...uniqueBy((entry: { key: string }) => entry.key, "Each key once"));

export type StorylineVariantDto = z.infer<typeof StorylineVariantSchema>;
export type StorylineEffectDto = z.infer<typeof StorylineEffectSchema>;

/**
 * All scene fields with their validation rules, including the asset fields a scene shows as its own
 * (`name` is the title of the asset). Request and response DTOs derive from it via `pick`.
 */
export const StorylineSectionBaseSchema = z.strictObject({
  id: uuidDto,
  assetId: uuidDto,
  campaignId: uuidDto,
  storylineId: uuidDto,
  name: AssetBaseSchema.shape.title,
  summary: AssetBaseSchema.shape.summary,
  status: AssetBaseSchema.shape.status,
  /** An act of the storyline; null: none. */
  actKey: rowKeyDto.nullable(),
  kind: z.enum(STORYLINE_SECTION_KINDS),
  /** Set exactly for ends. */
  endKind: z.enum(STORYLINE_END_KINDS).nullable(),
  /** A place of the campaign. */
  locationAssetId: uuidDto.nullable(),
  /** Markdown. */
  description: z.string().max(STORYLINE_DESCRIPTION_MAX_LENGTH),
  /** Markdown, read out at the table. */
  readAloud: z.string().max(STORYLINE_SECTION_TEXT_MAX_LENGTH),
  /** Raw text, never rendered as HTML. */
  gmNotes: optionalText(STORYLINE_GM_NOTES_MAX_LENGTH),
  /** Markdown, only for ends. */
  epilogue: z.string().trim().min(1).max(STORYLINE_SECTION_TEXT_MAX_LENGTH).nullable(),
  outcomes: StorylineOutcomesSchema,
  steps: StorylineStepsSchema,
  effects: StorylineEffectsSchema,
  variants: StorylineVariantsSchema,
  /** Only side scenes: when they become possible; null: always. */
  entryCondition: BoundedStorylineConditionSchema.nullable(),
  /** Only side scenes: may be played more than once. */
  repeatable: z.boolean(),
  /** Only ends: the storyline (its asset) the story goes on in. */
  nextStorylineAssetId: uuidDto.nullable(),
  /** The playlist (its asset) that plays in the scene; null: the storyline's. */
  playlistAssetId: playlistFieldDto,
  /** Ambience sounds (their assets) that play in the scene. */
  ambienceAssetIds: soundsFieldDto(AMBIENCE_FIELD_MAX),
});

/**
 * Effects naming an outcome the scene doesn't have (an end has none, so its effects follow it as a
 * whole: outcome null). On create a 400; on later writes the storyline's check refuses the state
 * (`EFFECT_OUTCOME_MISSING`), also when an outcome an effect names is removed.
 */
export function effectOutcomeIssues(value: {
  outcomes: readonly { key: string }[];
  effects: readonly { outcomeKey: string | null }[];
}): { path: (string | number)[]; message: string; outcomeKey: string }[] {
  const outcomes = new Set(value.outcomes.map((outcome) => outcome.key));

  return value.effects.flatMap((effect, index) =>
    effect.outcomeKey !== null && !outcomes.has(effect.outcomeKey)
      ? [{ path: ["effects", index, "outcomeKey"], message: "The scene has no such outcome", outcomeKey: effect.outcomeKey }]
      : [],
  );
}

/** The rules between the kind and the fields only ends or only side scenes have (or don't). */
export function sectionKindIssues(value: {
  kind: string;
  endKind: string | null;
  epilogue: string | null;
  outcomes: readonly unknown[];
  entryCondition?: unknown;
  repeatable?: boolean | undefined;
  nextStorylineAssetId?: string | null | undefined;
}): { path: string[]; message: string }[] {
  const end = value.kind === "END";
  const side = value.kind === "SIDE";
  const issues: { path: string[]; message: string }[] = [];

  if (!side && value.entryCondition != null) {
    issues.push({ path: ["entryCondition"], message: "Only side scenes have an entry condition" });
  }
  if (!side && value.repeatable === true) {
    issues.push({ path: ["repeatable"], message: "Only side scenes are repeatable" });
  }
  if (!end && value.nextStorylineAssetId != null) {
    issues.push({ path: ["nextStorylineAssetId"], message: "Only ends lead into another storyline" });
  }

  if (end !== (value.endKind !== null)) {
    issues.push({ path: ["endKind"], message: end ? "An end says how it turns out" : "Only ends turn out" });
  }
  if (!end && value.epilogue !== null) {
    issues.push({ path: ["epilogue"], message: "Only ends have an epilogue" });
  }
  if (end && value.outcomes.length > 0) {
    issues.push({ path: ["outcomes"], message: "An end has no outcomes" });
  }

  return issues;
}
