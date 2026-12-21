import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { CURRENCIES } from "#core/rules/vocabulary";
import { AssetBaseSchema } from "#src/modules/assets/index";
import {
  QUEST_COINS_MAX,
  QUEST_DESCRIPTION_MAX_LENGTH,
  QUEST_EXPERIENCE_MAX,
  QUEST_GM_NOTES_MAX_LENGTH,
  QUEST_GOAL_TEXT_MAX_LENGTH,
  QUEST_GOALS_MAX,
  QUEST_ITEM_ROLES,
  QUEST_ITEMS_MAX,
  QUEST_PREREQUISITE_TEXT_MAX_LENGTH,
  QUEST_PREREQUISITES_MAX,
  QUEST_REWARD_ITEMS_MAX,
  QUEST_REWARD_REPUTATION_MAX,
  QUEST_REWARD_TEXT_MAX_LENGTH,
  QUEST_RUNS_MAX,
  QUEST_STATES,
  QUEST_TYPES,
} from "#src/modules/quests/domain/entities/QuestsTable";

const optionalText = (max: number) => z.string().trim().min(1).max(max).nullable();

/** A key a row keeps while it is edited (goals, prerequisites), unique within its list. */
const rowKeyDto = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/);

const uniqueBy = <T>(key: (item: T) => string, message: string) => [
  (items: T[]) => new Set(items.map(key)).size === items.length,
  { message },
] as const;

/** A step of the quest; `hidden` keeps it from players until the game master reveals it. */
const QuestGoalSchema = z.strictObject({
  key: rowKeyDto,
  text: z.string().trim().min(1).max(QUEST_GOAL_TEXT_MAX_LENGTH),
  done: z.boolean(),
  optional: z.boolean(),
  hidden: z.boolean(),
});

/** What should be true before the quest is offered; only shown, nothing checks it yet. */
const QuestPrerequisiteSchema = z.discriminatedUnion("kind", [
  z.strictObject({ key: rowKeyDto, kind: z.literal("LEVEL"), level: z.number().int().min(1).max(20) }),
  z.strictObject({
    key: rowKeyDto,
    kind: z.literal("QUEST"),
    questAssetId: uuidDto,
    state: z.enum(QUEST_STATES),
  }),
  z.strictObject({ key: rowKeyDto, kind: z.literal("ITEM"), itemAssetId: uuidDto }),
  z.strictObject({
    key: rowKeyDto,
    kind: z.literal("REPUTATION"),
    subjectAssetId: uuidDto,
    /** The lowest points asked for, −100..100. */
    minPoints: z.number().int().min(-100).max(100),
  }),
  z.strictObject({
    key: rowKeyDto,
    kind: z.literal("OTHER"),
    text: z.string().trim().min(1).max(QUEST_PREREQUISITE_TEXT_MAX_LENGTH),
  }),
]);

const QuestItemSchema = z.strictObject({
  itemAssetId: uuidDto,
  role: z.enum(QUEST_ITEM_ROLES),
});

/** A change of the group's reputation, booked when the quest reaches the outcome (null: none). */
const QuestReputationRewardSchema = z
  .strictObject({
    subjectAssetId: uuidDto,
    success: z.number().int().min(-100).max(100).refine((value) => value !== 0).nullable(),
    failure: z.number().int().min(-100).max(100).refine((value) => value !== 0).nullable(),
  })
  .refine((value) => value.success !== null || value.failure !== null, {
    message: "A change on success or on failure",
  });

export const QuestRewardsSchema = z.strictObject({
  experience: z.number().int().min(1).max(QUEST_EXPERIENCE_MAX).nullable().default(null),
  coins: z
    .array(z.strictObject({ currency: z.enum(CURRENCIES), amount: z.number().int().min(1).max(QUEST_COINS_MAX) }))
    .max(CURRENCIES.length)
    .refine(...uniqueBy((entry: { currency: string }) => entry.currency, "Each currency once"))
    .default([]),
  items: z
    .array(z.strictObject({ itemAssetId: uuidDto, quantity: z.number().int().min(1).max(10_000) }))
    .max(QUEST_REWARD_ITEMS_MAX)
    .refine(...uniqueBy((entry: { itemAssetId: string }) => entry.itemAssetId, "Each item once"))
    .default([]),
  /** Anything else (trust, a blessing), as written. */
  other: optionalText(QUEST_REWARD_TEXT_MAX_LENGTH).default(null),
  reputation: z
    .array(QuestReputationRewardSchema)
    .max(QUEST_REWARD_REPUTATION_MAX)
    .refine(...uniqueBy((entry: { subjectAssetId: string }) => entry.subjectAssetId, "Each subject once"))
    .default([]),
});

export const QuestGoalsSchema = z
  .array(QuestGoalSchema)
  .max(QUEST_GOALS_MAX)
  .refine(...uniqueBy((goal: { key: string }) => goal.key, "Each key once"));

export const QuestPrerequisitesSchema = z
  .array(QuestPrerequisiteSchema)
  .max(QUEST_PREREQUISITES_MAX)
  .refine(...uniqueBy((entry: { key: string }) => entry.key, "Each key once"));

export const QuestItemsSchema = z
  .array(QuestItemSchema)
  .max(QUEST_ITEMS_MAX)
  .refine(...uniqueBy((entry: { itemAssetId: string }) => entry.itemAssetId, "Each item once"));

/**
 * All quest fields with their validation rules, including the asset fields a quest shows as its own
 * (`name` is the title of the asset). Request and response DTOs derive their fields from this schema
 * via `pick`.
 */
export const QuestBaseSchema = z.strictObject({
  id: uuidDto,
  assetId: uuidDto,
  campaignId: uuidDto,
  name: AssetBaseSchema.shape.title,
  summary: AssetBaseSchema.shape.summary,
  status: AssetBaseSchema.shape.status,
  type: z.enum(QUEST_TYPES),
  /** Where the quest stands in the game; `status` is about the content. */
  state: z.enum(QUEST_STATES),
  /** A person or faction of the campaign. */
  giverAssetId: uuidDto.nullable(),
  /** A person or faction of the campaign; null: at the giver. */
  handInAssetId: uuidDto.nullable(),
  /** A place of the campaign. */
  locationAssetId: uuidDto.nullable(),
  /** Markdown, shown to players; only the rendered `descriptionHtml` of a response is HTML. */
  description: z.string().max(QUEST_DESCRIPTION_MAX_LENGTH),
  /** Raw text for GMs and editors, never rendered as HTML. */
  gmNotes: optionalText(QUEST_GM_NOTES_MAX_LENGTH),
  goals: QuestGoalsSchema,
  prerequisites: QuestPrerequisitesSchema,
  items: QuestItemsSchema,
  rewards: QuestRewardsSchema,
  repeatable: z.boolean(),
  maxRuns: z.number().int().min(1).max(QUEST_RUNS_MAX).nullable(),
  run: z.number().int().min(1).max(QUEST_RUNS_MAX),
});

export type QuestGoalDto = z.infer<typeof QuestGoalSchema>;
export type QuestRewardsDto = z.infer<typeof QuestRewardsSchema>;
export type QuestPrerequisiteDto = z.infer<typeof QuestPrerequisiteSchema>;
export type QuestItemDto = z.infer<typeof QuestItemSchema>;
