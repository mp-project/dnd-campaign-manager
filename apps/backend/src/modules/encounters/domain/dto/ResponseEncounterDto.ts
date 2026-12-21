import { z } from "zod";

import { baseEntityResponseDto, isoDateTimeDto, uuidDto } from "#core/http/dto";
import {
  ENCOUNTER_DIFFICULTY_METHODS,
  ENCOUNTER_RATINGS,
  type EncounterDifficultyResult,
} from "#core/rules/encounterDifficulty";
import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import {
  BattlemapSchema,
  EncounterBaseSchema,
  EncounterChallengesSchema,
  EncounterMonstersSchema,
  EncounterNpcsSchema,
  EncounterPhasesSchema,
  EncounterRewardsSchema,
} from "#src/modules/encounters/domain/dto/BaseEncounterDto";
import type { EncounterWithAsset } from "#src/modules/encounters/domain/repository/EncountersRepository";

/** Content an encounter names (place, persons, monsters, items, subjects), by its asset, type and current name. */
const EncounterRefSchema = z.strictObject({
  assetId: uuidDto,
  assetType: z.string(),
  name: EncounterBaseSchema.shape.name,
});

/** HTML rendered by the server from Markdown; raw HTML and script links never get through. */
const htmlDto = z.string();

/**
 * How hard the encounter is for the group (see `#core/rules/encounterDifficulty`): the method of the
 * campaign's edition, the group it was computed for (`source`: the encounter's own or the
 * campaign's), the monsters' experience and the group's thresholds. `rating` is null without monsters;
 * `difficulty` is the game master's override where set, else the rating.
 */
const EncounterDifficultySchema = z.strictObject({
  method: z.enum(ENCOUNTER_DIFFICULTY_METHODS),
  party: z.strictObject({
    size: z.number().int(),
    level: z.number().int(),
    source: z.enum(["ENCOUNTER", "CAMPAIGN"]),
  }),
  monsterCount: z.number().int().min(0),
  experience: z.number().int().min(0),
  adjustedExperience: z.number().int().min(0),
  multiplier: z.number().nullable(),
  thresholds: z.strictObject({
    EASY: z.number().int(),
    MEDIUM: z.number().int(),
    HARD: z.number().int(),
    DEADLY: z.number().int().nullable(),
  }),
  rating: z.enum(ENCOUNTER_RATINGS).nullable(),
  difficulty: z.enum(ENCOUNTER_RATINGS).nullable(),
});

/**
 * Everything the encounter names, by current name, for the reader: the full view names all of it,
 * players only what they read.
 */
const EncounterNamedSchema = z.strictObject({
  references: z.array(EncounterRefSchema),
});

/**
 * View for GMs, editors and administrators. `version` and the audit fields belong to the encounter,
 * `assetVersion` to its asset; changes send both back. `rewardExperience` is the experience the
 * reward yields (from the monsters or as given).
 */
export const ResponseEncounterFullSchema = baseEntityResponseDto
  .extend(
    EncounterBaseSchema.pick({
      assetId: true,
      campaignId: true,
      name: true,
      summary: true,
      status: true,
      type: true,
      state: true,
      outcome: true,
      locationAssetId: true,
      opposingAlignment: true,
      triggerTiming: true,
      triggerText: true,
      playlistAssetId: true,
      soundAssetIds: true,
      description: true,
      gmNotes: true,
      difficultyOverride: true,
      partySize: true,
      partyLevel: true,
    }).shape,
  )
  .extend(EncounterNamedSchema.shape)
  .extend({
    view: z.literal("FULL"),
    assetVersion: z.number().int().positive(),
    descriptionHtml: htmlDto,
    // Stored rows are checked when written; responses don't refuse them again.
    phases: z.array(EncounterPhasesSchema.element),
    challenges: z.array(EncounterChallengesSchema.element),
    monsters: z.array(EncounterMonstersSchema.element),
    npcs: z.array(EncounterNpcsSchema.element),
    rewards: EncounterRewardsSchema,
    battlemap: BattlemapSchema.nullable(),
    difficulty: EncounterDifficultySchema,
    rewardExperience: z.number().int().min(0).nullable(),
  });

export const ResponseUpdateEncounterSchema = ResponseEncounterFullSchema.extend({
  merged: z.array(z.string()),
});

/**
 * What changing the state did to the group's reputation: `null` when it booked or took back nothing
 * (no victory or defeat reached or left, or the campaign keeps no reputation); `missing` names the
 * subjects without an account, which got nothing.
 */
export const ResponseEncounterStateSchema = ResponseEncounterFullSchema.extend({
  reputation: z
    .strictObject({
      booked: z.number().int().min(0),
      withdrawn: z.number().int().min(0),
      missing: z.array(EncounterRefSchema),
    })
    .nullable(),
});

/**
 * View for players, also the content of a share: the frame of the encounter. Strict, so nothing else
 * can leave the server: no monsters, phases, challenges, rewards, difficulty, GM notes, sides of
 * persons, audit data, or content they don't read.
 */
const ResponseEncounterPlayerSchema = EncounterBaseSchema.pick({
  id: true,
  assetId: true,
  name: true,
  summary: true,
  type: true,
  state: true,
  outcome: true,
  locationAssetId: true,
})
  .extend(EncounterNamedSchema.shape)
  .extend({
    view: z.literal("PLAYER"),
    updatedAt: isoDateTimeDto,
    descriptionHtml: htmlDto,
    /** Persons taking part that the reader reads. */
    npcAssetIds: z.array(uuidDto),
    battlemap: BattlemapSchema.nullable(),
  });

export const ResponseEncounterSchema = z.discriminatedUnion("view", [ResponseEncounterFullSchema, ResponseEncounterPlayerSchema]);

/** List entry for GMs and editors: enough to show, filter and act (texts, phases and challenges come with the detail). */
const ResponseEncounterListItemFullSchema = ResponseEncounterFullSchema.pick({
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
  outcome: true,
  locationAssetId: true,
  difficultyOverride: true,
  monsters: true,
  npcs: true,
  rewards: true,
  difficulty: true,
  rewardExperience: true,
  references: true,
});

const ResponseEncounterListItemPlayerSchema = ResponseEncounterPlayerSchema.pick({
  view: true,
  id: true,
  updatedAt: true,
  assetId: true,
  name: true,
  summary: true,
  type: true,
  state: true,
  outcome: true,
  locationAssetId: true,
  npcAssetIds: true,
  references: true,
});

/** Every encounter the viewer reads in one answer, by name. */
export const ResponseEncounterListSchema = z.strictObject({
  data: z.array(z.discriminatedUnion("view", [ResponseEncounterListItemFullSchema, ResponseEncounterListItemPlayerSchema])),
});

/** The player view on its own, for shares (`ContentPlayerView.schema`). */
export const EncounterPlayerViewSchema = ResponseEncounterPlayerSchema;

export type ResponseEncounterFullDto = z.infer<typeof ResponseEncounterFullSchema>;
export type ResponseEncounterPlayerDto = z.infer<typeof ResponseEncounterPlayerSchema>;
export type ResponseEncounterDto = z.infer<typeof ResponseEncounterSchema>;
export type ResponseEncounterListDto = z.infer<typeof ResponseEncounterListSchema>;
export type ResponseEncounterStateDto = z.infer<typeof ResponseEncounterStateSchema>;
export type EncounterRefDto = z.infer<typeof EncounterRefSchema>;
type EncounterDifficultyDto = z.infer<typeof EncounterDifficultySchema>;

/**
 * What the views name, filtered for the reader (`EncountersService.namedOf`): the references and
 * whether the reader reads a named asset (`shown`; the full view reads everything).
 */
export type EncounterNamed = { references: EncounterRefDto[]; shown: (assetId: string) => boolean };

/** What the full view computes besides the row: its difficulty and the experience of its reward. */
export type EncounterFigures = { difficulty: EncounterDifficultyDto; rewardExperience: number | null };

/** The stored parts, parsed (rows are checked when written). */
export function encounterParts(encounter: EncounterWithAsset["encounter"]) {
  return {
    phases: EncounterPhasesSchema.parse(encounter.phases),
    challenges: EncounterChallengesSchema.parse(encounter.challenges),
    monsters: EncounterMonstersSchema.parse(encounter.monsters),
    npcs: EncounterNpcsSchema.parse(encounter.npcs),
    rewards: EncounterRewardsSchema.parse(encounter.rewards),
    battlemap: encounter.battlemap === null ? null : BattlemapSchema.parse(encounter.battlemap),
  };
}

/** The computed difficulty with the override applied. */
export function toDifficulty(
  result: EncounterDifficultyResult,
  party: EncounterDifficultyDto["party"],
  override: EncounterWithAsset["encounter"]["difficultyOverride"],
): EncounterDifficultyDto {
  return { ...result, party, difficulty: override ?? result.rating };
}

export function toEncounterFullResponse(
  { encounter, asset }: EncounterWithAsset,
  named: EncounterNamed,
  figures: EncounterFigures,
): ResponseEncounterFullDto {
  return {
    view: "FULL",
    id: encounter.id,
    version: encounter.version,
    createdAt: encounter.createdAt.toISOString(),
    updatedAt: encounter.updatedAt.toISOString(),
    deletedAt: encounter.deletedAt?.toISOString() ?? null,
    createdBy: encounter.createdBy,
    updatedBy: encounter.updatedBy,
    assetId: encounter.assetId,
    assetVersion: asset.version,
    campaignId: encounter.campaignId,
    name: asset.title,
    summary: asset.summary,
    status: asset.status,
    type: encounter.type,
    state: encounter.state,
    outcome: encounter.outcome,
    locationAssetId: encounter.locationAssetId,
    opposingAlignment: encounter.opposingAlignment,
    triggerTiming: encounter.triggerTiming,
    triggerText: encounter.triggerText,
    playlistAssetId: encounter.playlistAssetId,
    soundAssetIds: [...encounter.soundAssetIds],
    description: encounter.description,
    descriptionHtml: renderSafeMarkdown("MARKDOWN", encounter.description),
    gmNotes: encounter.gmNotes,
    difficultyOverride: encounter.difficultyOverride,
    partySize: encounter.partySize,
    partyLevel: encounter.partyLevel,
    ...encounterParts(encounter),
    ...figures,
    references: named.references,
  };
}

export function toEncounterPlayerResponse({ encounter, asset }: EncounterWithAsset, named: EncounterNamed): ResponseEncounterPlayerDto {
  const { npcs, battlemap } = encounterParts(encounter);

  return {
    view: "PLAYER",
    id: encounter.id,
    assetId: encounter.assetId,
    name: asset.title,
    summary: asset.summary,
    type: encounter.type,
    state: encounter.state,
    outcome: encounter.outcome,
    locationAssetId: encounter.locationAssetId && named.shown(encounter.locationAssetId) ? encounter.locationAssetId : null,
    updatedAt: encounter.updatedAt.toISOString(),
    descriptionHtml: renderSafeMarkdown("MARKDOWN", encounter.description),
    npcAssetIds: npcs.map((npc) => npc.npcAssetId).filter((id) => named.shown(id)),
    battlemap,
    references: named.references,
  };
}

export function toEncounterListItemFull(
  row: EncounterWithAsset,
  named: EncounterNamed,
  figures: EncounterFigures,
): ResponseEncounterListDto["data"][number] {
  const full = toEncounterFullResponse(row, named, figures);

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
    outcome: full.outcome,
    locationAssetId: full.locationAssetId,
    difficultyOverride: full.difficultyOverride,
    monsters: full.monsters,
    npcs: full.npcs,
    rewards: full.rewards,
    difficulty: full.difficulty,
    rewardExperience: full.rewardExperience,
    references: full.references,
  };
}

export function toEncounterListItemPlayer(row: EncounterWithAsset, named: EncounterNamed): ResponseEncounterListDto["data"][number] {
  const player = toEncounterPlayerResponse(row, named);

  return {
    view: "PLAYER",
    id: player.id,
    updatedAt: player.updatedAt,
    assetId: player.assetId,
    name: player.name,
    summary: player.summary,
    type: player.type,
    state: player.state,
    outcome: player.outcome,
    locationAssetId: player.locationAssetId,
    npcAssetIds: player.npcAssetIds,
    references: player.references,
  };
}
