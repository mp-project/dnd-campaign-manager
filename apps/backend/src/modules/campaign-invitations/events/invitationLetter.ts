import type { PublicService } from "#core/app/publicService";
import { nameBasedUuid } from "#core/uuid";
import { campaignInvitationPush } from "#src/modules/campaign-invitations/email/CampaignInvitationEmailTemplate";
import type { CampaignInvitationsService } from "#src/modules/campaign-invitations/service/CampaignInvitationsService";
import type { NotificationsService } from "#src/modules/notifications/service/NotificationsService";

/** Message key of the letter; the client shows it in the reader's language. */
export const CAMPAIGN_INVITATION_LETTER_KEY = "notifications.letters.campaignInvitation";

/** Namespace of the letters' source ids (`nameBasedUuid`), fixed once. */
const LETTER_SOURCE_NAMESPACE = "6f1d4f0e-2a3b-4c5d-9e8f-7a6b5c4d3e2f";

type InvitationLetter = NonNullable<Awaited<ReturnType<CampaignInvitationsService["describeLetter"]>>>;

/**
 * Delivers the letter of one invitation. Its source is the invitation, not the event that noticed
 * it: an account gets one letter per invitation, whether it was invited by tag, had the address
 * already, or registered with it later; handling an event twice changes nothing.
 */
export function deliverInvitationLetter(
  notifications: PublicService<NotificationsService>,
  letter: InvitationLetter,
): Promise<unknown> {
  return notifications.deliver({
    userId: letter.userId,
    campaignId: letter.invitation.campaignId,
    kind: "CAMPAIGN_INVITATION",
    messageKey: CAMPAIGN_INVITATION_LETTER_KEY,
    params: {
      campaignName: letter.campaignName,
      invitedByName: letter.invitedByName,
      role: letter.invitation.role,
    },
    subjectId: letter.invitation.id,
    sourceEventId: nameBasedUuid(LETTER_SOURCE_NAMESPACE, letter.invitation.id),
    push: (locale) =>
      campaignInvitationPush({
        locale,
        campaignName: letter.campaignName,
        inviterName: letter.invitedByName,
        role: letter.invitation.role,
      }),
  });
}
