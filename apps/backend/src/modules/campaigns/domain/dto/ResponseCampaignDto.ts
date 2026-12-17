import { z } from "zod";

import { CAMPAIGN_VIEW_READ_ONLY_REASONS } from "#core/campaign/campaignWrites";
import { standardListResponseDto, uuidDto } from "#core/http/dto";
import { createStandardListResponse } from "#core/http/listResponse";
import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import { CampaignBaseSchema } from "#src/modules/campaigns/domain/dto/BaseCampaignDto";
import type {
  CampaignAggregate,
  CampaignSearchMatch,
} from "#src/modules/campaigns/domain/repository/CampaignsRepository";

export const ResponseCampaignSchema = CampaignBaseSchema.extend({
  /** The description (Markdown) rendered safely, for `SafeHtml`; null without a description. */
  descriptionHtml: z.string().nullable(),
  isOwner: z.boolean(),
  /** The viewer's role in the campaign; null for administrators without a membership. */
  role: z.enum(["OWNER", "EDITOR", "PLAYER"]).nullable(),
  /** Keys the viewer may use in this campaign, already limited to their role. */
  effectivePermissions: z.array(z.string().min(1)),
  /**
   * Why nothing in the campaign may change right now: archived, beyond its owner's plan (the owner
   * chooses which campaigns stay writable), being imported, or, for an administrator outside it, a
   * support view not unlocked for changes; null while writable.
   */
  readOnly: z.enum(CAMPAIGN_VIEW_READ_ONLY_REASONS).nullable(),
});

/** Why a listed campaign fits the search (`search`): its name or a member; null without a search. */
const CampaignSearchMatchSchema = z.strictObject({
  field: z.enum(["name", "member"]),
  member: z
    .strictObject({ displayName: z.string(), userTag: z.string(), isOwner: z.boolean() })
    .nullable(),
});

export const ResponseCampaignListItemSchema = ResponseCampaignSchema.extend({
  searchMatch: CampaignSearchMatchSchema.nullable(),
  /** Active members with an active account, the game master included (dashboard cards). */
  memberCount: z.number().int().min(0),
  /** The first five of them by name, the game master first (avatars on the card). */
  members: z.array(z.strictObject({ userId: uuidDto, displayName: z.string(), isOwner: z.boolean() })),
});

export const ResponseCampaignListSchema = standardListResponseDto(ResponseCampaignListItemSchema);

/** `merged` lists fields that kept a newer value because somebody else changed them. */
export const ResponseUpdateCampaignSchema = ResponseCampaignSchema.extend({
  merged: z.array(z.string().min(1)),
});

export type ResponseCampaignDto = z.infer<typeof ResponseCampaignSchema>;
export type ResponseCampaignListDto = z.infer<typeof ResponseCampaignListSchema>;
export type ResponseUpdateCampaignDto = z.infer<typeof ResponseUpdateCampaignSchema>;

export function toCampaignResponse(aggregate: CampaignAggregate): ResponseCampaignDto {
  const { campaign, isOwner, role, effectivePermissions, readOnly } = aggregate;

  return {
    id: campaign.id,
    version: campaign.version,
    createdAt: campaign.createdAt.toISOString(),
    updatedAt: campaign.updatedAt.toISOString(),
    deletedAt: campaign.deletedAt?.toISOString() ?? null,
    createdBy: campaign.createdBy,
    updatedBy: campaign.updatedBy,
    ownerUserId: campaign.ownerUserId,
    rulesetId: campaign.rulesetId,
    kind: campaign.kind,
    name: campaign.name,
    slug: campaign.slug,
    description: campaign.description,
    descriptionHtml: campaign.description ? renderSafeMarkdown("MARKDOWN", campaign.description) : null,
    status: campaign.status,
    archivedAt: campaign.archivedAt?.toISOString() ?? null,
    currentGameDay: campaign.currentGameDay,
    longRestCount: campaign.longRestCount,
    isOwner,
    role,
    effectivePermissions,
    readOnly: readOnly !== undefined ? readOnly : campaign.archivedAt ? "ARCHIVED" : null,
  };
}

export function toCampaignListResponse(
  aggregates: CampaignAggregate[],
  limit: number,
  total: number,
  matches: ReadonlyMap<string, CampaignSearchMatch> = new Map(),
): ResponseCampaignListDto {
  return createStandardListResponse({
    data: aggregates.map((aggregate) => ({
      ...toCampaignResponse(aggregate),
      searchMatch: matches.get(aggregate.campaign.id) ?? null,
      memberCount: aggregate.memberCount ?? 0,
      members: aggregate.members ?? [],
    })),
    limit,
    nextCursor: null,
    total,
  });
}

export function toUpdateCampaignResponse(
  aggregate: CampaignAggregate,
  merged: string[],
): ResponseUpdateCampaignDto {
  return { ...toCampaignResponse(aggregate), merged };
}
