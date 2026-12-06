import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import type { CampaignInvitationsService } from "#src/modules/campaign-invitations/service/CampaignInvitationsService";
import { WRITABLE_CAMPAIGNS_CHANGED_EVENT, type WritableCampaignsChangedEvent } from "#src/modules/campaigns/index";

/**
 * Campaigns of an owner that became read-only through the plan (another plan, or the owner chose
 * others to stay writable) can't take members: their pending invitations are taken back and their
 * letters deleted. In-process like the event; a missed one changes nothing about the rules, since
 * invitations of read-only campaigns can't be accepted anyway (`closedReason`).
 */
@EventHandler(WRITABLE_CAMPAIGNS_CHANGED_EVENT)
export class CloseInvitationsOfReadOnlyCampaignsHandler extends AbstractEventHandler<WritableCampaignsChangedEvent> {
  constructor(private readonly invitations: CampaignInvitationsService) {
    super();
  }

  async handle(event: WritableCampaignsChangedEvent): Promise<void> {
    await this.invitations.closeForReadOnlyCampaignsOf(event.payload.ownerUserId);
  }
}
