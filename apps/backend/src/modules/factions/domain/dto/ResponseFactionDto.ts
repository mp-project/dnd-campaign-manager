import { z } from "zod";

import { baseEntityResponseDto, isoDateTimeDto, uuidDto } from "#core/http/dto";
import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import { FactionBaseSchema } from "#src/modules/factions/domain/dto/BaseFactionDto";
import {
  FACTION_MEMBER_ROLES,
  FACTION_RELATIONSHIP_KINDS,
} from "#src/modules/factions/domain/entities/FactionsTable";
import type { FactionWithAsset } from "#src/modules/factions/domain/repository/FactionsRepository";

/** Content a faction names (its seat, persons, other factions), by its asset and current name. */
const FactionRefSchema = z.strictObject({
  assetId: uuidDto,
  name: FactionBaseSchema.shape.name,
});

/** A person of the faction (a `MEMBER_OF` link of the person); `linkId` changes or removes it. */
const FactionMemberSchema = z.strictObject({
  linkId: uuidDto,
  role: z.enum(FACTION_MEMBER_ROLES),
  person: FactionRefSchema,
});

/**
 * A relationship with another faction, the same both ways; `direction` says on which side it is
 * stored (`OUT`: this faction is the link's source), since only the source changes or removes it.
 */
const FactionRelationshipSchema = z.strictObject({
  linkId: uuidDto,
  direction: z.enum(["OUT", "IN"]),
  kind: z.enum(FACTION_RELATIONSHIP_KINDS),
  faction: FactionRefSchema,
});

/** A person's membership in the faction, in lists asked with `memberAssetId`. */
const FactionMembershipSchema = z.strictObject({
  linkId: uuidDto,
  role: z.enum(FACTION_MEMBER_ROLES),
});

/** HTML rendered by the server from Markdown; raw HTML and script links never get through. */
const htmlDto = z.string();

/** What the views name besides the faction's own fields, already filtered for the reader. */
const FactionNamedSchema = z.strictObject({
  /** Where the faction has its seat; null when nowhere, and for players who don't read the place. */
  seat: FactionRefSchema.nullable(),
  /** Known members (leaders first), only those the reader reads. */
  members: z.array(FactionMemberSchema),
  relationships: z.array(FactionRelationshipSchema),
});

/**
 * View for GMs, editors and administrators. `version` and the audit fields belong to the faction,
 * `assetVersion` to its asset; changes send both back.
 */
export const ResponseFactionFullSchema = baseEntityResponseDto
  .extend(
    FactionBaseSchema.pick({
      assetId: true,
      campaignId: true,
      name: true,
      summary: true,
      status: true,
      type: true,
      state: true,
      seatLocationAssetId: true,
      approxMembers: true,
      epithet: true,
      emblem: true,
      motto: true,
      goals: true,
      description: true,
      gmNotes: true,
      secret: true,
      secretRevealedAt: true,
    }).shape,
  )
  .extend(FactionNamedSchema.shape)
  .extend({
    view: z.literal("FULL"),
    assetVersion: z.number().int().positive(),
    goalsHtml: htmlDto,
    descriptionHtml: htmlDto,
    secretHtml: htmlDto.nullable(),
  });

export const ResponseUpdateFactionSchema = ResponseFactionFullSchema.extend({
  merged: z.array(z.string()),
});

/**
 * View for players, also the content of a share. Strict, so nothing else can leave the server: no
 * state, estimate, GM notes, unrevealed secret, audit data, or content they don't read.
 */
const ResponseFactionPlayerSchema = FactionBaseSchema.pick({
  id: true,
  assetId: true,
  name: true,
  summary: true,
  type: true,
  epithet: true,
  emblem: true,
  motto: true,
})
  .extend(FactionNamedSchema.shape)
  .extend({
    view: z.literal("PLAYER"),
    updatedAt: isoDateTimeDto,
    goalsHtml: htmlDto,
    descriptionHtml: htmlDto,
    /** The secret once revealed; null before. */
    secretHtml: htmlDto.nullable(),
  });

export const ResponseFactionSchema = z.discriminatedUnion("view", [
  ResponseFactionFullSchema,
  ResponseFactionPlayerSchema,
]);

/** Leaders, member count and relationships for the list (texts come with the detail). */
const FactionListPartsSchema = z.strictObject({
  leaders: z.array(FactionRefSchema),
  /** Known members the reader reads, leaders included. */
  memberCount: z.number().int().min(0),
  relationships: z.array(FactionRelationshipSchema),
  /** The asked person's membership (`memberAssetId`); null otherwise. */
  membership: FactionMembershipSchema.nullable(),
});

/** List entry for GMs and editors: enough to show, filter and act. */
const ResponseFactionListItemFullSchema = ResponseFactionFullSchema.pick({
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
  seat: true,
  approxMembers: true,
  epithet: true,
}).extend(FactionListPartsSchema.shape);

const ResponseFactionListItemPlayerSchema = ResponseFactionPlayerSchema.pick({
  view: true,
  id: true,
  updatedAt: true,
  assetId: true,
  name: true,
  summary: true,
  type: true,
  seat: true,
  epithet: true,
}).extend(FactionListPartsSchema.shape);

/** Every faction the viewer reads in one answer, by name. */
export const ResponseFactionListSchema = z.strictObject({
  data: z.array(
    z.discriminatedUnion("view", [ResponseFactionListItemFullSchema, ResponseFactionListItemPlayerSchema]),
  ),
});

/** The player view on its own, for shares (`ContentPlayerView.schema`). */
export const FactionPlayerViewSchema = ResponseFactionPlayerSchema;

export type ResponseFactionFullDto = z.infer<typeof ResponseFactionFullSchema>;
export type ResponseFactionPlayerDto = z.infer<typeof ResponseFactionPlayerSchema>;
export type ResponseFactionDto = z.infer<typeof ResponseFactionSchema>;
export type ResponseFactionListDto = z.infer<typeof ResponseFactionListSchema>;
export type FactionRefDto = z.infer<typeof FactionRefSchema>;
export type FactionMemberDto = z.infer<typeof FactionMemberSchema>;
export type FactionRelationshipDto = z.infer<typeof FactionRelationshipSchema>;
export type FactionMembershipDto = z.infer<typeof FactionMembershipSchema>;

/** What the views name, filtered for the reader (`FactionsService.namedOf`). */
export type FactionNamed = z.infer<typeof FactionNamedSchema>;

function secretHtmlOf(faction: FactionWithAsset["faction"], revealedOnly: boolean): string | null {
  if (faction.secret === null || (revealedOnly && faction.secretRevealedAt === null)) {
    return null;
  }

  return renderSafeMarkdown("MARKDOWN", faction.secret);
}

export function toFactionFullResponse({ faction, asset }: FactionWithAsset, named: FactionNamed): ResponseFactionFullDto {
  return {
    view: "FULL",
    id: faction.id,
    version: faction.version,
    createdAt: faction.createdAt.toISOString(),
    updatedAt: faction.updatedAt.toISOString(),
    deletedAt: faction.deletedAt?.toISOString() ?? null,
    createdBy: faction.createdBy,
    updatedBy: faction.updatedBy,
    assetId: faction.assetId,
    assetVersion: asset.version,
    campaignId: faction.campaignId,
    name: asset.title,
    summary: asset.summary,
    status: asset.status,
    type: faction.type,
    state: faction.state,
    seatLocationAssetId: faction.seatLocationAssetId,
    approxMembers: faction.approxMembers,
    epithet: faction.epithet,
    emblem: faction.emblem,
    motto: faction.motto,
    goals: faction.goals,
    goalsHtml: renderSafeMarkdown("MARKDOWN", faction.goals),
    description: faction.description,
    descriptionHtml: renderSafeMarkdown("MARKDOWN", faction.description),
    gmNotes: faction.gmNotes,
    secret: faction.secret,
    secretHtml: secretHtmlOf(faction, false),
    secretRevealedAt: faction.secretRevealedAt?.toISOString() ?? null,
    seat: named.seat,
    members: [...named.members],
    relationships: [...named.relationships],
  };
}

export function toFactionPlayerResponse({ faction, asset }: FactionWithAsset, named: FactionNamed): ResponseFactionPlayerDto {
  return {
    view: "PLAYER",
    id: faction.id,
    assetId: faction.assetId,
    name: asset.title,
    summary: asset.summary,
    type: faction.type,
    epithet: faction.epithet,
    emblem: faction.emblem,
    motto: faction.motto,
    updatedAt: faction.updatedAt.toISOString(),
    goalsHtml: renderSafeMarkdown("MARKDOWN", faction.goals),
    descriptionHtml: renderSafeMarkdown("MARKDOWN", faction.description),
    secretHtml: secretHtmlOf(faction, true),
    seat: named.seat,
    members: [...named.members],
    relationships: [...named.relationships],
  };
}

function listParts(named: FactionNamed, membership: FactionMembershipDto | null) {
  return {
    leaders: named.members.filter((member) => member.role === "LEADER").map((member) => member.person),
    memberCount: named.members.length,
    relationships: [...named.relationships],
    membership,
  };
}

export function toFactionListItemFull(
  { faction, asset }: FactionWithAsset,
  named: FactionNamed,
  membership: FactionMembershipDto | null,
): ResponseFactionListDto["data"][number] {
  return {
    view: "FULL",
    id: faction.id,
    version: faction.version,
    updatedAt: faction.updatedAt.toISOString(),
    assetId: faction.assetId,
    assetVersion: asset.version,
    name: asset.title,
    summary: asset.summary,
    status: asset.status,
    type: faction.type,
    state: faction.state,
    seat: named.seat,
    approxMembers: faction.approxMembers,
    epithet: faction.epithet,
    ...listParts(named, membership),
  };
}

export function toFactionListItemPlayer(
  { faction, asset }: FactionWithAsset,
  named: FactionNamed,
  membership: FactionMembershipDto | null,
): ResponseFactionListDto["data"][number] {
  return {
    view: "PLAYER",
    id: faction.id,
    updatedAt: faction.updatedAt.toISOString(),
    assetId: faction.assetId,
    name: asset.title,
    summary: asset.summary,
    type: faction.type,
    seat: named.seat,
    epithet: faction.epithet,
    ...listParts(named, membership),
  };
}
