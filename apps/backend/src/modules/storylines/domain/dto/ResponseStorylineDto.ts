import { z } from "zod";

import { baseEntityResponseDto, uuidDto } from "#core/http/dto";
import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import {
  StorylineActsSchema,
  StorylineBaseSchema,
  StorylineConnectionsSchema,
  StorylineRoutesSchema,
} from "#src/modules/storylines/domain/dto/BaseStorylineDto";
import { StorylinePositionSchema } from "#src/modules/storylines/domain/dto/SaveStorylinePositionsDto";
import {
  StorylineRefSchema,
  type StorylineRefDto,
  StorylineSectionSummarySchema,
  type StorylineSectionSummaryDto,
} from "#src/modules/storylines/domain/dto/ResponseStorylineSectionDto";
import type { StorylineWithAsset } from "#src/modules/storylines/domain/repository/StorylinesRepository";

/** Where the scenes lie on each canvas (`BOARD`, `FOCUS`); scenes never placed are missing. */
export const ResponseStorylinePositionsSchema = z.strictObject({
  BOARD: z.array(StorylinePositionSchema),
  FOCUS: z.array(StorylinePositionSchema),
});

/** An end of another storyline whose story goes on in this one, by current names. */
const StorylinePredecessorSchema = z.strictObject({
  storylineId: uuidDto,
  storylineAssetId: uuidDto,
  storylineName: StorylineBaseSchema.shape.name,
  sectionId: uuidDto,
  sectionAssetId: uuidDto,
  sectionName: StorylineBaseSchema.shape.name,
  endKind: StorylineSectionSummarySchema.shape.endKind,
});

/**
 * A storyline for GMs, editors and administrators (nobody else reads storylines). `version` and the
 * audit fields belong to the storyline, `assetVersion` to its asset; changes send both back.
 * `sections` are all its scenes, archived ones included (with their status); `references` name the
 * places of the scenes and the quests, factions, persons and places the conditions name, by current
 * name (also the storylines its ends lead into); `positions` the layout of the scenes on the canvases;
 * `followsFrom` the ends of other storylines (not archived) leading into this one.
 */
export const ResponseStorylineSchema = baseEntityResponseDto
  .extend(
    StorylineBaseSchema.pick({
      assetId: true,
      campaignId: true,
      name: true,
      summary: true,
      status: true,
      structure: true,
      state: true,
      description: true,
      gmNotes: true,
      playlistAssetId: true,
    }).shape,
  )
  .extend({
    assetVersion: z.number().int().positive(),
    descriptionHtml: z.string(),
    // Stored rows are checked when written; responses don't refuse them again.
    acts: z.array(StorylineActsSchema.element),
    routes: z.array(StorylineRoutesSchema.element),
    connections: z.array(StorylineConnectionsSchema.element),
    sections: z.array(StorylineSectionSummarySchema),
    references: z.array(StorylineRefSchema),
    positions: ResponseStorylinePositionsSchema,
    followsFrom: z.array(StorylinePredecessorSchema),
  });

export const ResponseUpdateStorylineSchema = ResponseStorylineSchema.extend({
  merged: z.array(z.string()),
});

/** List entry: the storyline with acts, routes, connections and scenes for the tree, without its texts. */
const ResponseStorylineListItemSchema = ResponseStorylineSchema.pick({
  id: true,
  version: true,
  updatedAt: true,
  assetId: true,
  assetVersion: true,
  name: true,
  summary: true,
  status: true,
  structure: true,
  state: true,
  acts: true,
  routes: true,
  connections: true,
  sections: true,
  playlistAssetId: true,
});

/** Every storyline of the campaign in one answer, by name. */
export const ResponseStorylineListSchema = z.strictObject({
  data: z.array(ResponseStorylineListItemSchema),
});

export type ResponseStorylineDto = z.infer<typeof ResponseStorylineSchema>;
export type ResponseStorylinePositionsDto = z.infer<typeof ResponseStorylinePositionsSchema>;
export type ResponseStorylineListDto = z.infer<typeof ResponseStorylineListSchema>;
export type StorylinePredecessorDto = z.infer<typeof StorylinePredecessorSchema>;

/** The stored parts of a storyline, parsed (rows are checked when written). */
export function storylineParts(storyline: StorylineWithAsset["storyline"]) {
  return {
    acts: StorylineActsSchema.parse(storyline.acts),
    routes: StorylineRoutesSchema.parse(storyline.routes),
    connections: StorylineConnectionsSchema.parse(storyline.connections),
  };
}

export function toStorylineResponse(
  { storyline, asset }: StorylineWithAsset,
  sections: StorylineSectionSummaryDto[],
  references: StorylineRefDto[],
  positions: ResponseStorylinePositionsDto,
  followsFrom: StorylinePredecessorDto[],
): ResponseStorylineDto {
  return {
    id: storyline.id,
    version: storyline.version,
    createdAt: storyline.createdAt.toISOString(),
    updatedAt: storyline.updatedAt.toISOString(),
    deletedAt: storyline.deletedAt?.toISOString() ?? null,
    createdBy: storyline.createdBy,
    updatedBy: storyline.updatedBy,
    assetId: storyline.assetId,
    assetVersion: asset.version,
    campaignId: storyline.campaignId,
    name: asset.title,
    summary: asset.summary,
    status: asset.status,
    structure: storyline.structure,
    state: storyline.state,
    description: storyline.description,
    descriptionHtml: renderSafeMarkdown("MARKDOWN", storyline.description),
    gmNotes: storyline.gmNotes,
    playlistAssetId: storyline.playlistAssetId,
    ...storylineParts(storyline),
    sections,
    references,
    positions,
    followsFrom,
  };
}

export function toStorylineListItem(
  row: StorylineWithAsset,
  sections: StorylineSectionSummaryDto[],
): ResponseStorylineListDto["data"][number] {
  const full = toStorylineResponse(row, sections, [], { BOARD: [], FOCUS: [] }, []);

  return {
    id: full.id,
    version: full.version,
    updatedAt: full.updatedAt,
    assetId: full.assetId,
    assetVersion: full.assetVersion,
    name: full.name,
    summary: full.summary,
    status: full.status,
    structure: full.structure,
    state: full.state,
    acts: full.acts,
    routes: full.routes,
    connections: full.connections,
    sections: full.sections,
    playlistAssetId: full.playlistAssetId,
  };
}
