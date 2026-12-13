import { z } from "zod";

import { CampaignInvitationBaseSchema } from "#src/modules/campaign-invitations/domain/dto/BaseCampaignInvitationDto";
import { AcceptCampaignInvitationSchema } from "#src/modules/campaign-invitations/domain/dto/RequestCampaignInvitationDto";

/** The email's token in the body (never in the address, so it stays out of logs and history). */
export const PreviewCampaignInvitationSchema = AcceptCampaignInvitationSchema;

/**
 * What the invitation link shows before signing in: an open invitation names campaign, inviter,
 * role and end; a closed one only why (`expired`, `changed`). Never the address or an account.
 */
export const CampaignInvitationPreviewResponseSchema = z.discriminatedUnion("state", [
  z.strictObject({
    state: z.literal("open"),
    campaignName: z.string().min(1),
    invitedByName: z.string().min(1).nullable(),
    role: CampaignInvitationBaseSchema.shape.role,
    expiresAt: CampaignInvitationBaseSchema.shape.expiresAt,
    /** The prepared character the invited person takes over, by its current name. */
    characterName: z.string().nullable(),
  }),
  z.strictObject({ state: z.literal("closed"), reason: z.enum(["expired", "changed", "campaignReadOnly"]) }),
]);

export type CampaignInvitationPreviewResponseDto = z.infer<typeof CampaignInvitationPreviewResponseSchema>;

export function toCampaignInvitationPreviewResponse(
  preview:
    | { state: "open"; campaignName: string; invitedByName: string | null; role: CampaignInvitationPreviewRole; expiresAt: Date; characterName: string | null }
    | { state: "closed"; reason: "expired" | "changed" | "campaignReadOnly" },
): CampaignInvitationPreviewResponseDto {
  return preview.state === "open" ? { ...preview, expiresAt: preview.expiresAt.toISOString() } : preview;
}

type CampaignInvitationPreviewRole = z.infer<typeof CampaignInvitationBaseSchema.shape.role>;
