import { z } from "zod";

import { baseEntityResponseDto, isoDateTimeDto, uuidDto } from "#core/http/dto";
import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import { type ResponseStatBlockDto, ResponseStatBlockSchema } from "#src/modules/actors/index";
import { NpcBaseSchema } from "#src/modules/npcs/domain/dto/BaseNpcDto";
import { NPC_RELATIONSHIP_KINDS } from "#src/modules/npcs/domain/entities/NpcsTable";
import type { NpcWithAsset } from "#src/modules/npcs/domain/repository/NpcsRepository";

/** Content a person names (species, place, other persons), by its asset and current name. */
const NpcRefSchema = z.strictObject({
  assetId: uuidDto,
  name: NpcBaseSchema.shape.name,
});

/**
 * A relationship with another person: the person's own (`OUT`) and those of others to it (`IN`),
 * with the person at the other end; `linkId` changes or removes it through the link routes.
 */
const NpcRelationshipSchema = z.strictObject({
  linkId: uuidDto,
  direction: z.enum(["OUT", "IN"]),
  kind: z.enum(NPC_RELATIONSHIP_KINDS),
  person: NpcRefSchema,
});

/** HTML rendered by the server from Markdown; raw HTML and script links never get through. */
const htmlDto = z.string();

/** What the views name besides the person's own fields, already filtered for the reader. */
const NpcNamedSchema = z.strictObject({
  /** The species asset; null with free text or none, and for players who don't read it. */
  species: NpcRefSchema.nullable(),
  /** Where the person is staying; null when nowhere, and for players who don't read the place. */
  location: NpcRefSchema.nullable(),
});

/**
 * View for GMs, editors and administrators. `version` and the audit fields belong to the person,
 * `assetVersion` to its asset and `statBlock.version` to its stat block; changes send them back.
 */
export const ResponseNpcFullSchema = baseEntityResponseDto
  .extend(
    NpcBaseSchema.pick({
      assetId: true,
      campaignId: true,
      name: true,
      summary: true,
      status: true,
      role: true,
      roleLabel: true,
      attitude: true,
      lifeStatus: true,
      speciesAssetId: true,
      speciesText: true,
      locationAssetId: true,
      epithet: true,
      appearance: true,
      voice: true,
      description: true,
      gmNotes: true,
      secret: true,
      secretRevealedAt: true,
      level: true,
    }).shape,
  )
  .extend(NpcNamedSchema.shape)
  .extend({
    view: z.literal("FULL"),
    /** The stat block with its computed values (proficiency bonus of the level); null without one. */
    statBlock: ResponseStatBlockSchema.nullable(),
    assetVersion: z.number().int().positive(),
    descriptionHtml: htmlDto,
    secretHtml: htmlDto.nullable(),
    relationships: z.array(NpcRelationshipSchema),
  });

export const ResponseUpdateNpcSchema = ResponseNpcFullSchema.extend({
  merged: z.array(z.string()),
});

/**
 * View for players, also the content of a share. Strict, so nothing else can leave the server: no
 * attitude, life status, voice, GM notes, unrevealed secret, level or stat block, audit data, or
 * content they don't read.
 */
const ResponseNpcPlayerSchema = NpcBaseSchema.pick({
  id: true,
  assetId: true,
  name: true,
  summary: true,
  role: true,
  roleLabel: true,
  speciesText: true,
  epithet: true,
  appearance: true,
})
  .extend(NpcNamedSchema.shape)
  .extend({
    view: z.literal("PLAYER"),
    updatedAt: isoDateTimeDto,
    descriptionHtml: htmlDto,
    /** The secret once revealed; null before. */
    secretHtml: htmlDto.nullable(),
    relationships: z.array(NpcRelationshipSchema),
  });

export const ResponseNpcSchema = z.discriminatedUnion("view", [ResponseNpcFullSchema, ResponseNpcPlayerSchema]);

/** List entry for GMs and editors: enough to show, filter and act; texts come with the detail. */
const ResponseNpcListItemFullSchema = ResponseNpcFullSchema.pick({
  view: true,
  id: true,
  version: true,
  updatedAt: true,
  assetId: true,
  assetVersion: true,
  name: true,
  summary: true,
  status: true,
  role: true,
  roleLabel: true,
  attitude: true,
  lifeStatus: true,
  speciesText: true,
  species: true,
  location: true,
  epithet: true,
}).extend({
  /** Whether the person has a stat block. */
  hasStatBlock: z.boolean(),
});

const ResponseNpcListItemPlayerSchema = ResponseNpcPlayerSchema.pick({
  view: true,
  id: true,
  updatedAt: true,
  assetId: true,
  name: true,
  summary: true,
  role: true,
  roleLabel: true,
  speciesText: true,
  species: true,
  location: true,
  epithet: true,
});

/** Every person the viewer reads in one answer, by name. */
export const ResponseNpcListSchema = z.strictObject({
  data: z.array(z.discriminatedUnion("view", [ResponseNpcListItemFullSchema, ResponseNpcListItemPlayerSchema])),
});

/** The player view on its own, for shares (`ContentPlayerView.schema`). */
export const NpcPlayerViewSchema = ResponseNpcPlayerSchema;

export type ResponseNpcFullDto = z.infer<typeof ResponseNpcFullSchema>;
export type ResponseNpcPlayerDto = z.infer<typeof ResponseNpcPlayerSchema>;
export type ResponseNpcDto = z.infer<typeof ResponseNpcSchema>;
export type ResponseNpcListDto = z.infer<typeof ResponseNpcListSchema>;
export type NpcRefDto = z.infer<typeof NpcRefSchema>;
export type NpcRelationshipDto = z.infer<typeof NpcRelationshipSchema>;

/** What the views name, filtered for the reader (`NpcsService.namedOf`). */
export type NpcNamed = z.infer<typeof NpcNamedSchema>;

function secretHtmlOf(npc: NpcWithAsset["npc"], revealedOnly: boolean): string | null {
  if (npc.secret === null || (revealedOnly && npc.secretRevealedAt === null)) {
    return null;
  }

  return renderSafeMarkdown("MARKDOWN", npc.secret);
}

export function toNpcFullResponse(
  { npc, asset }: NpcWithAsset,
  named: NpcNamed,
  relationships: readonly NpcRelationshipDto[],
  statBlock: ResponseStatBlockDto | null,
): ResponseNpcFullDto {
  return {
    view: "FULL",
    id: npc.id,
    version: npc.version,
    createdAt: npc.createdAt.toISOString(),
    updatedAt: npc.updatedAt.toISOString(),
    deletedAt: npc.deletedAt?.toISOString() ?? null,
    createdBy: npc.createdBy,
    updatedBy: npc.updatedBy,
    assetId: npc.assetId,
    assetVersion: asset.version,
    campaignId: npc.campaignId,
    name: asset.title,
    summary: asset.summary,
    status: asset.status,
    role: npc.role,
    roleLabel: npc.roleLabel,
    attitude: npc.attitude,
    lifeStatus: npc.lifeStatus,
    speciesAssetId: npc.speciesAssetId,
    speciesText: npc.speciesText,
    locationAssetId: npc.locationAssetId,
    epithet: npc.epithet,
    appearance: npc.appearance,
    voice: npc.voice,
    description: npc.description,
    descriptionHtml: renderSafeMarkdown("MARKDOWN", npc.description),
    gmNotes: npc.gmNotes,
    secret: npc.secret,
    secretHtml: secretHtmlOf(npc, false),
    secretRevealedAt: npc.secretRevealedAt?.toISOString() ?? null,
    level: npc.level,
    statBlock,
    species: named.species,
    location: named.location,
    relationships: [...relationships],
  };
}

export function toNpcPlayerResponse(
  { npc, asset }: NpcWithAsset,
  named: NpcNamed,
  relationships: readonly NpcRelationshipDto[],
): ResponseNpcPlayerDto {
  return {
    view: "PLAYER",
    id: npc.id,
    assetId: npc.assetId,
    name: asset.title,
    summary: asset.summary,
    role: npc.role,
    roleLabel: npc.roleLabel,
    speciesText: npc.speciesText,
    epithet: npc.epithet,
    appearance: npc.appearance,
    updatedAt: npc.updatedAt.toISOString(),
    descriptionHtml: renderSafeMarkdown("MARKDOWN", npc.description),
    secretHtml: secretHtmlOf(npc, true),
    species: named.species,
    location: named.location,
    relationships: [...relationships],
  };
}

export function toNpcListItemFull(
  { npc, asset }: NpcWithAsset,
  named: NpcNamed,
  hasStatBlock: boolean,
): ResponseNpcListDto["data"][number] {
  return {
    view: "FULL",
    id: npc.id,
    version: npc.version,
    updatedAt: npc.updatedAt.toISOString(),
    assetId: npc.assetId,
    assetVersion: asset.version,
    name: asset.title,
    summary: asset.summary,
    status: asset.status,
    role: npc.role,
    roleLabel: npc.roleLabel,
    attitude: npc.attitude,
    lifeStatus: npc.lifeStatus,
    speciesText: npc.speciesText,
    species: named.species,
    location: named.location,
    epithet: npc.epithet,
    hasStatBlock,
  };
}

export function toNpcListItemPlayer({ npc, asset }: NpcWithAsset, named: NpcNamed): ResponseNpcListDto["data"][number] {
  return {
    view: "PLAYER",
    id: npc.id,
    updatedAt: npc.updatedAt.toISOString(),
    assetId: npc.assetId,
    name: asset.title,
    summary: asset.summary,
    role: npc.role,
    roleLabel: npc.roleLabel,
    speciesText: npc.speciesText,
    species: named.species,
    location: named.location,
    epithet: npc.epithet,
  };
}
