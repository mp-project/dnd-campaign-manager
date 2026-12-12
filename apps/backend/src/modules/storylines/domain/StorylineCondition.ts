import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { rowKeyDto } from "#src/modules/storylines/domain/dto/StorylineRowDto";

/** How deep conditions nest: a group of groups of groups of a condition. */
export const STORYLINE_CONDITION_MAX_DEPTH = 4;
/** Conditions of one group (`ALL`, `ANY`). */
const STORYLINE_CONDITION_GROUP_MAX = 20;
const STORYLINE_CONDITION_OUTCOMES_MAX = 10;

/**
 * The states of a quest, as the quests module names them (`QuestState`); repeated here, since
 * storylines only store them in conditions and effects and never read quest internals.
 */
export const STORYLINE_QUEST_STATES = ["PLANNED", "OFFERED", "ACCEPTED", "COMPLETED", "FAILED"] as const;

/** The tiers of the group's reputation, as the reputation module names them, lowest first. */
const STORYLINE_REPUTATION_TIERS = ["HOSTILE", "SUSPICIOUS", "NEUTRAL", "RESPECTED", "ALLIED"] as const;

type StorylineQuestState = (typeof STORYLINE_QUEST_STATES)[number];
type StorylineReputationTier = (typeof STORYLINE_REPUTATION_TIERS)[number];

/**
 * When a connection may be taken, as a tree: all or any of several conditions, the opposite of one,
 * or a fact of the game (a scene of the storyline played or ending with one of its outcomes, a
 * story flag set, a quest in one of the states, the group's reputation with a faction, person or
 * place at least at a tier). Only stored for now; the game table evaluates them later.
 */
export type StorylineCondition =
  | { type: "ALL" | "ANY"; conditions: StorylineCondition[] }
  | { type: "NOT"; condition: StorylineCondition }
  | { type: "OUTCOME"; sectionId: string; outcomeKeys: string[] }
  | { type: "SECTION_PLAYED"; sectionId: string }
  | { type: "FLAG"; flagId: string }
  | { type: "QUEST_STATE"; questAssetId: string; states: StorylineQuestState[] }
  | { type: "REPUTATION_TIER"; subjectAssetId: string; minTier: StorylineReputationTier };

const uniqueList = <T extends z.ZodType<string>>(item: T, max: number) =>
  z
    .array(item)
    .min(1)
    .max(max)
    .refine((values) => new Set(values).size === values.length, { message: "Each value once" });

/** Recursive, so a named component of the OpenAPI document (see `#core/rules/contracts`); depth is checked where it is used. */
export const StorylineConditionSchema: z.ZodType<StorylineCondition> = z.lazy(() =>
  z.discriminatedUnion("type", [
    z.strictObject({
      type: z.enum(["ALL", "ANY"]),
      conditions: z.array(StorylineConditionSchema).min(1).max(STORYLINE_CONDITION_GROUP_MAX),
    }),
    z.strictObject({ type: z.literal("NOT"), condition: StorylineConditionSchema }),
    z.strictObject({
      type: z.literal("OUTCOME"),
      sectionId: uuidDto,
      outcomeKeys: uniqueList(rowKeyDto, STORYLINE_CONDITION_OUTCOMES_MAX),
    }),
    z.strictObject({ type: z.literal("SECTION_PLAYED"), sectionId: uuidDto }),
    z.strictObject({ type: z.literal("FLAG"), flagId: uuidDto }),
    z.strictObject({
      type: z.literal("QUEST_STATE"),
      questAssetId: uuidDto,
      states: uniqueList(z.enum(STORYLINE_QUEST_STATES), STORYLINE_QUEST_STATES.length),
    }),
    z.strictObject({
      type: z.literal("REPUTATION_TIER"),
      subjectAssetId: uuidDto,
      minTier: z.enum(STORYLINE_REPUTATION_TIERS),
    }),
  ]),
);

z.globalRegistry.add(StorylineConditionSchema, { id: "StorylineCondition" });

/** A condition at most `STORYLINE_CONDITION_MAX_DEPTH` deep (scene variants, side scenes' entry). */
export const BoundedStorylineConditionSchema = StorylineConditionSchema.refine(
  (condition) => conditionDepth(condition) <= STORYLINE_CONDITION_MAX_DEPTH,
  { message: `Conditions nest at most ${STORYLINE_CONDITION_MAX_DEPTH} deep` },
);

/** How deep the tree is: a single condition is 1, a group adds one. */
export function conditionDepth(condition: StorylineCondition): number {
  switch (condition.type) {
    case "ALL":
    case "ANY":
      return 1 + Math.max(0, ...condition.conditions.map(conditionDepth));
    case "NOT":
      return 1 + conditionDepth(condition.condition);
    default:
      return 1;
  }
}

/** Every single condition of the tree (not the groups) with its path below the tree's root. */
export function conditionLeaves(
  condition: StorylineCondition,
  path: readonly (string | number)[] = [],
): { condition: Exclude<StorylineCondition, { type: "ALL" | "ANY" | "NOT" }>; path: (string | number)[] }[] {
  switch (condition.type) {
    case "ALL":
    case "ANY":
      return condition.conditions.flatMap((child, index) => conditionLeaves(child, [...path, "conditions", index]));
    case "NOT":
      return conditionLeaves(condition.condition, [...path, "condition"]);
    default:
      return [{ condition, path: [...path] }];
  }
}
