import { z } from "zod";

import { baseEntityResponseDto } from "#core/http/dto";
import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import {
  StorylineActsSchema,
  StorylineBaseSchema,
  StorylineConnectionsSchema,
} from "#src/modules/storylines/domain/dto/BaseStorylineDto";
import {
  StorylineRefSchema,
  type StorylineRefDto,
  StorylineSectionSummarySchema,
  type StorylineSectionSummaryDto,
} from "#src/modules/storylines/domain/dto/ResponseStorylineSectionDto";
import type { StorylineWithAsset } from "#src/modules/storylines/domain/repository/StorylinesRepository";

/**
 * A storyline for GMs, editors and administrators (nobody else reads storylines). `version` and the
 * audit fields belong to the storyline, `assetVersion` to its asset; changes send both back.
 * `sections` are all its scenes, archived ones included (with their status); `references` name the
 * places of the scenes by current name.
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
    }).shape,
  )
  .extend({
    assetVersion: z.number().int().positive(),
    descriptionHtml: z.string(),
    // Stored rows are checked when written; responses don't refuse them again.
    acts: z.array(StorylineActsSchema.element),
    connections: z.array(StorylineConnectionsSchema.element),
    sections: z.array(StorylineSectionSummarySchema),
    references: z.array(StorylineRefSchema),
  });

export const ResponseUpdateStorylineSchema = ResponseStorylineSchema.extend({
  merged: z.array(z.string()),
});

/** List entry: the storyline with acts, connections and scenes for the tree, without its texts. */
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
  connections: true,
  sections: true,
});

/** Every storyline of the campaign in one answer, by name. */
export const ResponseStorylineListSchema = z.strictObject({
  data: z.array(ResponseStorylineListItemSchema),
});

export type ResponseStorylineDto = z.infer<typeof ResponseStorylineSchema>;
export type ResponseStorylineListDto = z.infer<typeof ResponseStorylineListSchema>;

/** The stored parts of a storyline, parsed (rows are checked when written). */
export function storylineParts(storyline: StorylineWithAsset["storyline"]) {
  return {
    acts: StorylineActsSchema.parse(storyline.acts),
    connections: StorylineConnectionsSchema.parse(storyline.connections),
  };
}

export function toStorylineResponse(
  { storyline, asset }: StorylineWithAsset,
  sections: StorylineSectionSummaryDto[],
  references: StorylineRefDto[],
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
    ...storylineParts(storyline),
    sections,
    references,
  };
}

export function toStorylineListItem(
  row: StorylineWithAsset,
  sections: StorylineSectionSummaryDto[],
): ResponseStorylineListDto["data"][number] {
  const full = toStorylineResponse(row, sections, []);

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
    connections: full.connections,
    sections: full.sections,
  };
}
