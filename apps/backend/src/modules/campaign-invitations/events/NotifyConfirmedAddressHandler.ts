import type { PublicService } from "#core/app/publicService";
import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import type { AccountAddressConfirmedEvent } from "#src/modules/auth/index";
import { deliverInvitationLetter } from "#src/modules/campaign-invitations/events/invitationLetter";
import type { CampaignInvitationsService } from "#src/modules/campaign-invitations/service/CampaignInvitationsService";
import type { NotificationsService } from "#src/modules/notifications/service/NotificationsService";

/**
 * An account got its verified address (registered after an invitation to it, or changed its
 * address): the open invitations to that address come as letters now, like they would have if the
 * account had existed. Invitations that have a letter already keep that one (one per invitation).
 */
@EventHandler("auth.account.addressConfirmed", { durable: true })
export class NotifyConfirmedAddressHandler extends AbstractEventHandler<AccountAddressConfirmedEvent> {
  constructor(
    private readonly invitations: CampaignInvitationsService,
    private readonly notifications: PublicService<NotificationsService>,
  ) {
    super();
  }

  async handle(event: AccountAddressConfirmedEvent): Promise<void> {
    const letters = await this.invitations.describeLettersForAccount(event.payload.userId, new Date());

    for (const letter of letters) {
      await deliverInvitationLetter(this.notifications, letter);
    }
  }
}
