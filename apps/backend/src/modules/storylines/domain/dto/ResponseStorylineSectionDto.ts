import { z } from "zod";

import { baseEntityResponseDto, isoDateTimeDto, uuidDto } from "#core/http/dto";
import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import { StorylineBaseSchema } from "#src/modules/storylines/domain/dto/BaseStorylineDto";
import {
  StorylineEffectsSchema,
  StorylineOutcomesSchema,
  StorylineSectionBaseSchema,
  StorylineStepsSchema,
  StorylineVariantsSchema,
} from "#src/modules/storylines/domain/dto/BaseStorylineSectionDto";
import type {
  StorylineSectionWithAsset,
  StorylineWithAsset,
} from "#src/modules/storylines/domain/repository/StorylinesRepository";
import { StorylineConditionSchema } from "#src/modules/storylines/domain/StorylineCondition";

/**
 * Content a scene names (its place, the places, persons and encounters of its steps, the quests,
 * factions, persons, places and items of its effects), by current name.
 */
export const StorylineRefSchema = z.strictObject({
  assetId: uuidDto,
  assetType: z.string(),
  name: StorylineSectionBaseSchema.shape.name,
});

/** HTML rendered by the server from Markdown; raw HTML and script links never get through. */
const htmlDto = z.string();

/** A scene in the answers about its storyline: enough to show it in the tree and the graph. */
export const StorylineSectionSummarySchema = z.strictObject({
  id: uuidDto,
  version: z.number().int().positive(),
  updatedAt: isoDateTimeDto,
  assetId: uuidDto,
  assetVersion: z.number().int().positive(),
  name: StorylineSectionBaseSchema.shape.name,
  summary: StorylineSectionBaseSchema.shape.summary,
  status: StorylineSectionBaseSchema.shape.status,
  kind: StorylineSectionBaseSchema.shape.kind,
  endKind: StorylineSectionBaseSchema.shape.endKind,
  actKey: z.string().nullable(),
  locationAssetId: StorylineSectionBaseSchema.shape.locationAssetId,
  // Stored rows are checked when written; responses don't refuse them again.
  outcomes: z.array(StorylineOutcomesSchema.element),
  stepCount: z.number().int().min(0),
  variantCount: z.number().int().min(0),
  /** Side scenes: whether they wait for an entry condition, and may be played more than once. */
  hasEntryCondition: z.boolean(),
  repeatable: z.boolean(),
  nextStorylineAssetId: uuidDto.nullable(),
  /** The scene's own music (playlist and ambience assets); null/empty: none of its own. */
  playlistAssetId: uuidDto.nullable(),
  ambienceAssetIds: z.array(uuidDto),
});

/** A variant of a scene with its Markdown texts rendered (null: like the scene). */
const StorylineVariantResponseSchema = StorylineVariantsSchema.element.extend({
  readAloudHtml: htmlDto.nullable(),
  descriptionHtml: htmlDto.nullable(),
});

/** A connection seen from one scene: the scene at its other end, by current name. */
const StorylineSectionConnectionSchema = z.strictObject({
  key: z.string(),
  sectionId: uuidDto,
  assetId: uuidDto,
  name: StorylineSectionBaseSchema.shape.name,
  kind: StorylineSectionBaseSchema.shape.kind,
  status: StorylineSectionBaseSchema.shape.status,
  /** Outcomes of the scene it starts from; none: at every outcome. */
  outcomeKeys: z.array(z.string()),
  note: z.string().nullable(),
  condition: StorylineConditionSchema.nullable(),
  routeKey: z.string().nullable(),
});

/**
 * A scene for GMs, editors and administrators (nobody else reads storylines). `version` and the
 * audit fields belong to the scene, `assetVersion` to its asset; changes send both back. `connections`
 * are the storyline's connections from and to this scene; `effects` what should follow its outcomes.
 */
export const ResponseStorylineSectionSchema = baseEntityResponseDto
  .extend(
    StorylineSectionBaseSchema.pick({
      assetId: true,
      campaignId: true,
      storylineId: true,
      name: true,
      summary: true,
      status: true,
      kind: true,
      endKind: true,
      locationAssetId: true,
      description: true,
      readAloud: true,
      gmNotes: true,
      epilogue: true,
      repeatable: true,
      nextStorylineAssetId: true,
      playlistAssetId: true,
    }).shape,
  )
  .extend({
    assetVersion: z.number().int().positive(),
    actKey: z.string().nullable(),
    storyline: z.strictObject({
      id: uuidDto,
      assetId: uuidDto,
      name: StorylineBaseSchema.shape.name,
      status: StorylineBaseSchema.shape.status,
      structure: StorylineBaseSchema.shape.structure,
    }),
    descriptionHtml: htmlDto,
    readAloudHtml: htmlDto,
    epilogueHtml: htmlDto.nullable(),
    outcomes: z.array(StorylineOutcomesSchema.element),
    steps: z.array(StorylineStepsSchema.element),
    effects: z.array(StorylineEffectsSchema.element),
    variants: z.array(StorylineVariantResponseSchema),
    entryCondition: StorylineConditionSchema.nullable(),
    ambienceAssetIds: z.array(uuidDto),
    connections: z.strictObject({
      outgoing: z.array(StorylineSectionConnectionSchema),
      incoming: z.array(StorylineSectionConnectionSchema),
    }),
    references: z.array(StorylineRefSchema),
  });

export const ResponseUpdateStorylineSectionSchema = ResponseStorylineSectionSchema.extend({
  merged: z.array(z.string()),
});

/** A scene in the campaign-wide list (search hits, "appears in"), with its storyline. */
const ResponseStorylineSectionListItemSchema = StorylineSectionSummarySchema.extend({
  storylineId: uuidDto,
  storylineName: StorylineBaseSchema.shape.name,
  steps: z.array(StorylineStepsSchema.element),
  references: z.array(StorylineRefSchema),
});

export const ResponseStorylineSectionListSchema = z.strictObject({
  data: z.array(ResponseStorylineSectionListItemSchema),
});

export type StorylineRefDto = z.infer<typeof StorylineRefSchema>;
export type StorylineSectionSummaryDto = z.infer<typeof StorylineSectionSummarySchema>;
export type ResponseStorylineSectionDto = z.infer<typeof ResponseStorylineSectionSchema>;
export type ResponseStorylineSectionListDto = z.infer<typeof ResponseStorylineSectionListSchema>;
type SectionConnectionDto = z.infer<typeof StorylineSectionConnectionSchema>;

/** The stored parts of a scene, parsed (rows are checked when written). */
export function sectionParts(section: StorylineSectionWithAsset["section"]) {
  return {
    outcomes: StorylineOutcomesSchema.parse(section.outcomes),
    steps: StorylineStepsSchema.parse(section.steps),
    effects: StorylineEffectsSchema.parse(section.effects),
    variants: StorylineVariantsSchema.parse(section.variants),
    entryCondition: section.entryCondition === null ? null : StorylineConditionSchema.parse(section.entryCondition),
  };
}

export function toStorylineSectionSummary({ section, asset }: StorylineSectionWithAsset): StorylineSectionSummaryDto {
  const { outcomes, steps, variants } = sectionParts(section);

  return {
    id: section.id,
    version: section.version,
    updatedAt: section.updatedAt.toISOString(),
    assetId: section.assetId,
    assetVersion: asset.version,
    name: asset.title,
    summary: asset.summary,
    status: asset.status,
    kind: section.kind,
    endKind: section.endKind,
    actKey: section.actKey,
    locationAssetId: section.locationAssetId,
    outcomes,
    stepCount: steps.length,
    variantCount: variants.length,
    hasEntryCondition: section.entryCondition !== null,
    repeatable: section.repeatable,
    nextStorylineAssetId: section.nextStorylineAssetId,
    playlistAssetId: section.playlistAssetId,
    ambienceAssetIds: [...section.ambienceAssetIds],
  };
}

export function toStorylineSectionResponse(
  { section, asset }: StorylineSectionWithAsset,
  context: {
    storyline: StorylineWithAsset;
    connections: { outgoing: SectionConnectionDto[]; incoming: SectionConnectionDto[] };
    references: StorylineRefDto[];
  },
): ResponseStorylineSectionDto {
  const { storyline } = context;
  const parts = sectionParts(section);

  return {
    id: section.id,
    version: section.version,
    createdAt: section.createdAt.toISOString(),
    updatedAt: section.updatedAt.toISOString(),
    deletedAt: section.deletedAt?.toISOString() ?? null,
    createdBy: section.createdBy,
    updatedBy: section.updatedBy,
    assetId: section.assetId,
    assetVersion: asset.version,
    campaignId: section.campaignId,
    storylineId: section.storylineId,
    storyline: {
      id: storyline.storyline.id,
      assetId: storyline.asset.id,
      name: storyline.asset.title,
      status: storyline.asset.status,
      structure: storyline.storyline.structure,
    },
    name: asset.title,
    summary: asset.summary,
    status: asset.status,
    actKey: section.actKey,
    kind: section.kind,
    endKind: section.endKind,
    locationAssetId: section.locationAssetId,
    description: section.description,
    descriptionHtml: renderSafeMarkdown("MARKDOWN", section.description),
    readAloud: section.readAloud,
    readAloudHtml: renderSafeMarkdown("MARKDOWN", section.readAloud),
    gmNotes: section.gmNotes,
    epilogue: section.epilogue,
    epilogueHtml: section.epilogue === null ? null : renderSafeMarkdown("MARKDOWN", section.epilogue),
    repeatable: section.repeatable,
    nextStorylineAssetId: section.nextStorylineAssetId,
    playlistAssetId: section.playlistAssetId,
    ambienceAssetIds: [...section.ambienceAssetIds],
    ...parts,
    variants: parts.variants.map((variant) => ({
      ...variant,
      readAloudHtml: variant.readAloud === null ? null : renderSafeMarkdown("MARKDOWN", variant.readAloud),
      descriptionHtml: variant.description === null ? null : renderSafeMarkdown("MARKDOWN", variant.description),
    })),
    connections: context.connections,
    references: context.references,
  };
}
