import { z } from "zod";

import { standardListResponseDto } from "#core/http/dto";
import { createStandardListResponse } from "#core/http/listResponse";
import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import { CampaignInvitationBaseSchema } from "#src/modules/campaign-invitations/domain/dto/BaseCampaignInvitationDto";
import type { CampaignInvitationRow } from "#src/modules/campaign-invitations/domain/repository/CampaignInvitationsRepository";
import { ResponseMediaLinkSchema } from "#src/modules/media/domain/dto/MediaLinkDto";
import { UserBaseSchema } from "#src/modules/users/domain/dto/BaseUsersDto";

export const CampaignInvitationResponseSchema = CampaignInvitationBaseSchema.pick({
  id: true,
  email: true,
  role: true,
  status: true,
  expiresAt: true,
  createdAt: true,
}).extend({
  /** The address an invitation by email went to; null for one by user tag (the account's address stays private). */
  email: CampaignInvitationBaseSchema.shape.email.nullable(),
  /** The account an invitation by user tag names; null for one by email address. */
  userTag: CampaignInvitationBaseSchema.shape.userTag.nullable(),
  /** The prepared character the invited person takes over, with its current name (null once gone). */
  characterId: CampaignInvitationBaseSchema.shape.id.nullable(),
  characterName: z.string().nullable(),
});

export const CampaignInvitationListResponseSchema = standardListResponseDto(
  CampaignInvitationResponseSchema,
);

/**
 * An invitation of the account's own list, with what the invited person needs to decide: the
 * campaign's name, description, ruleset and picture, who invited them (null once that account is
 * gone) and the prepared character waiting for them.
 */
const MyCampaignInvitationResponseSchema = CampaignInvitationBaseSchema.pick({
  campaignId: true,
  role: true,
  expiresAt: true,
  createdAt: true,
}).extend({
  invitationId: CampaignInvitationBaseSchema.shape.id,
  campaignName: z.string().min(1),
  invitedByName: z.string().min(1).nullable(),
  /** The campaign's description (Markdown) rendered safely; null without one. */
  campaignDescriptionHtml: z.string().nullable(),
  ruleset: z.strictObject({ name: z.string(), editionYear: z.number().int() }).nullable(),
  /** A signed link to the campaign's picture; null without one, or while it isn't ready. */
  picture: ResponseMediaLinkSchema.nullable(),
  characterName: z.string().nullable(),
});

type InvitedCampaignDetails = Pick<
  z.infer<typeof MyCampaignInvitationResponseSchema>,
  "ruleset" | "picture" | "characterName"
> & { description: string | null };

export const MyCampaignInvitationListResponseSchema = z.strictObject({
  data: z.array(MyCampaignInvitationResponseSchema),
});

export const AcceptCampaignInvitationResponseSchema = CampaignInvitationBaseSchema.pick({
  campaignId: true,
  role: true,
}).extend({
  membershipId: CampaignInvitationBaseSchema.shape.id,
  /** The account was a member before this answer (accepted another way, or joined otherwise). */
  alreadyMember: z.boolean(),
  /** The prepared character the new member took over; null when there was none or it was taken meanwhile. */
  characterId: CampaignInvitationBaseSchema.shape.id.nullable(),
});

export const CampaignInvitationTargetResponseSchema = CampaignInvitationBaseSchema.pick({
  userTag: true,
}).extend({ displayName: UserBaseSchema.shape.displayName });

export type CampaignInvitationResponseDto = z.infer<typeof CampaignInvitationResponseSchema>;
export type CampaignInvitationListResponseDto = z.infer<typeof CampaignInvitationListResponseSchema>;
export type MyCampaignInvitationListResponseDto = z.infer<
  typeof MyCampaignInvitationListResponseSchema
>;
export type AcceptCampaignInvitationResponseDto = z.infer<
  typeof AcceptCampaignInvitationResponseSchema
>;
export type CampaignInvitationTargetResponseDto = z.infer<
  typeof CampaignInvitationTargetResponseSchema
>;

export function toCampaignInvitationResponse(
  invitation: CampaignInvitationRow,
  userTag: string | null,
  characterName: string | null = null,
): CampaignInvitationResponseDto {
  return {
    id: invitation.id,
    email: invitation.targetUserId ? null : invitation.email,
    userTag,
    characterId: invitation.characterId,
    characterName,
    role: invitation.role,
    status: invitation.status,
    expiresAt: invitation.expiresAt.toISOString(),
    createdAt: invitation.createdAt.toISOString(),
  };
}

export function toCampaignInvitationListResponse(
  invitations: CampaignInvitationRow[],
  userTagById: ReadonlyMap<string, string>,
  characterNames: ReadonlyMap<string, string> = new Map(),
): CampaignInvitationListResponseDto {
  const data = invitations.map((invitation) =>
    toCampaignInvitationResponse(
      invitation,
      invitation.targetUserId ? (userTagById.get(invitation.targetUserId) ?? null) : null,
      invitation.characterId ? (characterNames.get(invitation.characterId) ?? null) : null,
    ),
  );

  return createStandardListResponse({
    data,
    limit: Math.max(data.length, 1),
    nextCursor: null,
    total: data.length,
  });
}

export function toMyCampaignInvitationListResponse(
  invitations: Array<{ invitation: CampaignInvitationRow; campaignName: string; invitedByName: string | null } & InvitedCampaignDetails>,
): MyCampaignInvitationListResponseDto {
  return {
    data: invitations.map(({ invitation, campaignName, invitedByName, description, ruleset, picture, characterName }) => ({
      invitationId: invitation.id,
      campaignId: invitation.campaignId,
      campaignName,
      invitedByName,
      campaignDescriptionHtml: description ? renderSafeMarkdown("MARKDOWN", description) : null,
      ruleset,
      picture,
      characterName,
      role: invitation.role,
      expiresAt: invitation.expiresAt.toISOString(),
      createdAt: invitation.createdAt.toISOString(),
    })),
  };
}
