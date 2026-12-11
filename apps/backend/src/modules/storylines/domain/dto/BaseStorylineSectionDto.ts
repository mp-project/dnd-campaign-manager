import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { AssetBaseSchema } from "#src/modules/assets/index";
import { optionalText, rowKeyDto, uniqueBy } from "#src/modules/storylines/domain/dto/BaseStorylineDto";
import {
  STORYLINE_DESCRIPTION_MAX_LENGTH,
  STORYLINE_END_KINDS,
  STORYLINE_GM_NOTES_MAX_LENGTH,
  STORYLINE_OUTCOME_LABEL_MAX_LENGTH,
  STORYLINE_SECTION_KINDS,
  STORYLINE_SECTION_OUTCOMES_MAX,
  STORYLINE_SECTION_STEPS_MAX,
  STORYLINE_SECTION_TEXT_MAX_LENGTH,
  STORYLINE_STEP_DESCRIPTION_MAX_LENGTH,
  STORYLINE_STEP_DURATION_MAX,
  STORYLINE_STEP_TITLE_MAX_LENGTH,
  STORYLINE_STEP_TYPES,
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

export const StorylineOutcomesSchema = z
  .array(StorylineOutcomeSchema)
  .max(STORYLINE_SECTION_OUTCOMES_MAX)
  .refine(...uniqueBy((entry: { key: string }) => entry.key, "Each key once"));

export const StorylineStepsSchema = z
  .array(StorylineStepSchema)
  .max(STORYLINE_SECTION_STEPS_MAX)
  .refine(...uniqueBy((entry: { key: string }) => entry.key, "Each key once"));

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
});

/** The rules between the kind and the fields only ends have (or don't). */
export function sectionKindIssues(value: {
  kind: string;
  endKind: string | null;
  epilogue: string | null;
  outcomes: readonly unknown[];
}): { path: string[]; message: string }[] {
  const end = value.kind === "END";
  const issues: { path: string[]; message: string }[] = [];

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
