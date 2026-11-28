import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { campaignInvitationPush } from "#src/modules/campaign-invitations/email/CampaignInvitationEmailTemplate";
import type { CampaignInvitationCreatedEvent } from "#src/modules/campaign-invitations/events/CampaignInvitationCreatedEvent";
import type { CampaignInvitationsService } from "#src/modules/campaign-invitations/service/CampaignInvitationsService";
import type { NotificationsService } from "#src/modules/notifications/service/NotificationsService";

/** Message key of the letter; the client shows it in the reader's language. */
export const CAMPAIGN_INVITATION_LETTER_KEY = "notifications.letters.campaignInvitation";

/**
 * Besides the mail, the invited account gets a letter in the app, from which it can accept or
 * decline (through the invitation routes, like the mail's link), and a push message if it wants
 * one for invitations. Decided when the worker runs: an
 * invitation that is no longer open, an address without an account and a member get none. Durable,
 * and the event id keeps a second run from writing a second letter.
 */
@EventHandler("campaign-invitations.invitation.created", { durable: true })
export class NotifyInvitedAccountHandler extends AbstractEventHandler<CampaignInvitationCreatedEvent> {
  constructor(
    private readonly invitations: CampaignInvitationsService,
    private readonly notifications: NotificationsService,
  ) {
    super();
  }

  async handle(event: CampaignInvitationCreatedEvent): Promise<void> {
    const letter = await this.invitations.describeLetter(event.payload.invitationId, new Date());

    if (!letter) {
      return;
    }

    await this.notifications.deliver({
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
      sourceEventId: event.id,
      push: (locale) =>
        campaignInvitationPush({
          locale,
          campaignName: letter.campaignName,
          inviterName: letter.invitedByName,
          role: letter.invitation.role,
        }),
    });
  }
}
