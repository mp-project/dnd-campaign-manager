import { z } from "zod";

import { baseEntityResponseDto, isoDateTimeDto, uuidDto } from "#core/http/dto";
import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import {
  type QuestGoalDto,
  QuestBaseSchema,
  type QuestItemDto,
  QuestRewardsSchema,
  QuestGoalsSchema,
  QuestItemsSchema,
  QuestPrerequisitesSchema,
} from "#src/modules/quests/domain/dto/BaseQuestDto";
import type { QuestWithAsset } from "#src/modules/quests/domain/repository/QuestsRepository";

/** Content a quest names (giver, place, items, other quests …), by its asset, type and current name. */
const QuestRefSchema = z.strictObject({
  assetId: uuidDto,
  assetType: z.string(),
  name: QuestBaseSchema.shape.name,
});

/** HTML rendered by the server from Markdown; raw HTML and script links never get through. */
const htmlDto = z.string();

/** A step as players see it (hidden ones are left out). */
const QuestGoalPlayerSchema = z.strictObject({
  key: z.string(),
  text: z.string(),
  done: z.boolean(),
  optional: z.boolean(),
});

/** Rewards as players see them: without the reputation, which players never learn. */
const QuestRewardsPlayerSchema = QuestRewardsSchema.omit({ reputation: true });

/** How many goals are done, of those the reader sees (optional ones included). */
const QuestProgressSchema = z.strictObject({
  done: z.number().int().min(0),
  total: z.number().int().min(0),
});

/**
 * Everything the quest names, by current name, for the reader: the full view names all of it,
 * players only what they read. Fields naming content the reader doesn't read are null or left out.
 */
const QuestNamedSchema = z.strictObject({
  references: z.array(QuestRefSchema),
});

/**
 * View for GMs, editors and administrators. `version` and the audit fields belong to the quest,
 * `assetVersion` to its asset; changes send both back.
 */
export const ResponseQuestFullSchema = baseEntityResponseDto
  .extend(
    QuestBaseSchema.pick({
      assetId: true,
      campaignId: true,
      name: true,
      summary: true,
      status: true,
      type: true,
      state: true,
      giverAssetId: true,
      handInAssetId: true,
      locationAssetId: true,
      description: true,
      gmNotes: true,
      repeatable: true,
      maxRuns: true,
      run: true,
    }).shape,
  )
  .extend(QuestNamedSchema.shape)
  .extend({
    view: z.literal("FULL"),
    assetVersion: z.number().int().positive(),
    descriptionHtml: htmlDto,
    // Stored rows are checked when written; responses don't refuse them again.
    goals: z.array(QuestGoalsSchema.element),
    prerequisites: z.array(QuestPrerequisitesSchema.element),
    items: z.array(QuestItemsSchema.element),
    rewards: QuestRewardsSchema,
    progress: QuestProgressSchema,
  });

export const ResponseUpdateQuestSchema = ResponseQuestFullSchema.extend({
  merged: z.array(z.string()),
});

/**
 * What changing the state did to the group's reputation: `null` when it booked or took back nothing
 * (no outcome reached or left, or the campaign keeps no reputation); `missing` names the subjects
 * without an account, which got nothing.
 */
export const ResponseQuestStateSchema = ResponseQuestFullSchema.extend({
  reputation: z
    .strictObject({
      booked: z.number().int().min(0),
      withdrawn: z.number().int().min(0),
      missing: z.array(QuestRefSchema),
    })
    .nullable(),
});

/**
 * View for players, also the content of a share. Strict, so nothing else can leave the server: no
 * GM notes, prerequisites, reputation, hidden goals, audit data, or content they don't read.
 */
const ResponseQuestPlayerSchema = QuestBaseSchema.pick({
  id: true,
  assetId: true,
  name: true,
  summary: true,
  type: true,
  state: true,
  giverAssetId: true,
  handInAssetId: true,
  locationAssetId: true,
  repeatable: true,
  maxRuns: true,
  run: true,
})
  .extend(QuestNamedSchema.shape)
  .extend({
    view: z.literal("PLAYER"),
    updatedAt: isoDateTimeDto,
    descriptionHtml: htmlDto,
    goals: z.array(QuestGoalPlayerSchema),
    items: z.array(QuestItemsSchema.element),
    rewards: QuestRewardsPlayerSchema,
    progress: QuestProgressSchema,
  });

export const ResponseQuestSchema = z.discriminatedUnion("view", [ResponseQuestFullSchema, ResponseQuestPlayerSchema]);

/** List entry for GMs and editors: enough to show, filter and act (texts and goals come with the detail). */
const ResponseQuestListItemFullSchema = ResponseQuestFullSchema.pick({
  view: true,
  id: true,
  version: true,
  updatedAt: true,
  assetId: true,
  assetVersion: true,
  name: true,
  summary: true,
  status: true,
  type: true,
  state: true,
  giverAssetId: true,
  handInAssetId: true,
  locationAssetId: true,
  prerequisites: true,
  rewards: true,
  repeatable: true,
  maxRuns: true,
  run: true,
  progress: true,
  references: true,
});

const ResponseQuestListItemPlayerSchema = ResponseQuestPlayerSchema.pick({
  view: true,
  id: true,
  updatedAt: true,
  assetId: true,
  name: true,
  summary: true,
  type: true,
  state: true,
  giverAssetId: true,
  handInAssetId: true,
  locationAssetId: true,
  rewards: true,
  repeatable: true,
  maxRuns: true,
  run: true,
  progress: true,
  references: true,
});

/** Every quest the viewer reads in one answer, by name. */
export const ResponseQuestListSchema = z.strictObject({
  data: z.array(z.discriminatedUnion("view", [ResponseQuestListItemFullSchema, ResponseQuestListItemPlayerSchema])),
});

/** The player view on its own, for shares (`ContentPlayerView.schema`). */
export const QuestPlayerViewSchema = ResponseQuestPlayerSchema;

export type ResponseQuestFullDto = z.infer<typeof ResponseQuestFullSchema>;
export type ResponseQuestPlayerDto = z.infer<typeof ResponseQuestPlayerSchema>;
export type ResponseQuestDto = z.infer<typeof ResponseQuestSchema>;
export type ResponseQuestListDto = z.infer<typeof ResponseQuestListSchema>;
export type ResponseQuestStateDto = z.infer<typeof ResponseQuestStateSchema>;
export type QuestRefDto = z.infer<typeof QuestRefSchema>;

/**
 * What the views name, filtered for the reader (`QuestsService.namedOf`): the references and
 * whether the reader reads a named asset (`shown`; the full view reads everything).
 */
export type QuestNamed = { references: QuestRefDto[]; shown: (assetId: string) => boolean };

/** The stored parts, parsed (rows are checked when written). */
export function questParts(quest: QuestWithAsset["quest"]) {
  return {
    goals: QuestGoalsSchema.parse(quest.goals),
    prerequisites: QuestPrerequisitesSchema.parse(quest.prerequisites),
    items: QuestItemsSchema.parse(quest.items),
    rewards: QuestRewardsSchema.parse(quest.rewards),
  };
}

function progressOf(goals: readonly Pick<QuestGoalDto, "done">[]) {
  return { done: goals.filter((goal) => goal.done).length, total: goals.length };
}

function playerGoals(goals: readonly QuestGoalDto[]) {
  return goals.filter((goal) => !goal.hidden).map(({ key, text, done, optional }) => ({ key, text, done, optional }));
}

function playerRewards(rewards: ReturnType<typeof questParts>["rewards"], named: QuestNamed) {
  return {
    experience: rewards.experience,
    coins: rewards.coins,
    items: rewards.items.filter((item) => named.shown(item.itemAssetId)),
    other: rewards.other,
  };
}

const shownOrNull = (assetId: string | null, named: QuestNamed) => (assetId && named.shown(assetId) ? assetId : null);

const playerItems = (items: readonly QuestItemDto[], named: QuestNamed) =>
  items.filter((item) => named.shown(item.itemAssetId));

export function toQuestFullResponse({ quest, asset }: QuestWithAsset, named: QuestNamed): ResponseQuestFullDto {
  const parts = questParts(quest);

  return {
    view: "FULL",
    id: quest.id,
    version: quest.version,
    createdAt: quest.createdAt.toISOString(),
    updatedAt: quest.updatedAt.toISOString(),
    deletedAt: quest.deletedAt?.toISOString() ?? null,
    createdBy: quest.createdBy,
    updatedBy: quest.updatedBy,
    assetId: quest.assetId,
    assetVersion: asset.version,
    campaignId: quest.campaignId,
    name: asset.title,
    summary: asset.summary,
    status: asset.status,
    type: quest.type,
    state: quest.state,
    giverAssetId: quest.giverAssetId,
    handInAssetId: quest.handInAssetId,
    locationAssetId: quest.locationAssetId,
    description: quest.description,
    descriptionHtml: renderSafeMarkdown("MARKDOWN", quest.description),
    gmNotes: quest.gmNotes,
    ...parts,
    repeatable: quest.repeatable,
    maxRuns: quest.maxRuns,
    run: quest.run,
    progress: progressOf(parts.goals),
    references: named.references,
  };
}

export function toQuestPlayerResponse({ quest, asset }: QuestWithAsset, named: QuestNamed): ResponseQuestPlayerDto {
  const parts = questParts(quest);
  const goals = playerGoals(parts.goals);

  return {
    view: "PLAYER",
    id: quest.id,
    assetId: quest.assetId,
    name: asset.title,
    summary: asset.summary,
    type: quest.type,
    state: quest.state,
    giverAssetId: shownOrNull(quest.giverAssetId, named),
    handInAssetId: shownOrNull(quest.handInAssetId, named),
    locationAssetId: shownOrNull(quest.locationAssetId, named),
    updatedAt: quest.updatedAt.toISOString(),
    descriptionHtml: renderSafeMarkdown("MARKDOWN", quest.description),
    goals,
    items: playerItems(parts.items, named),
    rewards: playerRewards(parts.rewards, named),
    repeatable: quest.repeatable,
    maxRuns: quest.maxRuns,
    run: quest.run,
    progress: progressOf(goals),
    references: named.references,
  };
}

export function toQuestListItemFull(row: QuestWithAsset, named: QuestNamed): ResponseQuestListDto["data"][number] {
  const full = toQuestFullResponse(row, named);

  return {
    view: "FULL",
    id: full.id,
    version: full.version,
    updatedAt: full.updatedAt,
    assetId: full.assetId,
    assetVersion: full.assetVersion,
    name: full.name,
    summary: full.summary,
    status: full.status,
    type: full.type,
    state: full.state,
    giverAssetId: full.giverAssetId,
    handInAssetId: full.handInAssetId,
    locationAssetId: full.locationAssetId,
    prerequisites: full.prerequisites,
    rewards: full.rewards,
    repeatable: full.repeatable,
    maxRuns: full.maxRuns,
    run: full.run,
    progress: full.progress,
    references: full.references,
  };
}

export function toQuestListItemPlayer(row: QuestWithAsset, named: QuestNamed): ResponseQuestListDto["data"][number] {
  const player = toQuestPlayerResponse(row, named);

  return {
    view: "PLAYER",
    id: player.id,
    updatedAt: player.updatedAt,
    assetId: player.assetId,
    name: player.name,
    summary: player.summary,
    type: player.type,
    state: player.state,
    giverAssetId: player.giverAssetId,
    handInAssetId: player.handInAssetId,
    locationAssetId: player.locationAssetId,
    rewards: player.rewards,
    repeatable: player.repeatable,
    maxRuns: player.maxRuns,
    run: player.run,
    progress: player.progress,
    references: player.references,
  };
}
