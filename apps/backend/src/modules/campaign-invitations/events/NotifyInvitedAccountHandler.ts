import type { PublicService } from "#core/app/publicService";
import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import type { CampaignInvitationCreatedEvent } from "#src/modules/campaign-invitations/events/CampaignInvitationCreatedEvent";
import { deliverInvitationLetter } from "#src/modules/campaign-invitations/events/invitationLetter";
import type { CampaignInvitationsService } from "#src/modules/campaign-invitations/service/CampaignInvitationsService";
import type { NotificationsService } from "#src/modules/notifications/service/NotificationsService";

/**
 * Besides the mail, the invited account gets a letter in the app, from which it can accept or
 * decline (through the invitation routes, like the mail's link), and a push message if it wants
 * one for invitations. Decided when the worker runs: an invitation that is no longer open, an
 * address without an account and a member get none; an address that gets its account later is
 * `NotifyConfirmedAddressHandler`'s. Durable, and one letter per invitation keeps a second run from
 * writing a second letter.
 */
@EventHandler("campaign-invitations.invitation.created", { durable: true })
export class NotifyInvitedAccountHandler extends AbstractEventHandler<CampaignInvitationCreatedEvent> {
  constructor(
    private readonly invitations: CampaignInvitationsService,
    private readonly notifications: PublicService<NotificationsService>,
  ) {
    super();
  }

  async handle(event: CampaignInvitationCreatedEvent): Promise<void> {
    const letter = await this.invitations.describeLetter(event.payload.invitationId, new Date());

    if (letter) {
      await deliverInvitationLetter(this.notifications, letter);
    }
  }
}
