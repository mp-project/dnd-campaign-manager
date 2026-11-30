import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import type { RealtimeBroker } from "#core/realtime/index";
import {
  CAMPAIGN_DELETED_EVENT,
  type CampaignDeletedEvent,
} from "#src/modules/campaigns/events/CampaignDeletedEvent";

/**
 * A campaign was deleted for good: every former member's sockets leave its rooms and the member
 * loads the campaign again, which now answers 404 (the client forgets it and shows not-found). The
 * one who deleted it hears the same (other tabs; an admin need not be a member), and accounts whose
 * letters about it went with it (invitations) reload their inbox.
 */
@EventHandler(CAMPAIGN_DELETED_EVENT)
export class PublishCampaignDeletedHandler extends AbstractEventHandler<CampaignDeletedEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle(event: CampaignDeletedEvent): Promise<void> {
    const campaignId = event.campaignId;

    if (!campaignId) return;

    const lostAccess = new Set(event.payload.memberIds);

    if (event.actorId) lostAccess.add(event.actorId);

    for (const userId of lostAccess) {
      // Leaving goes out at once, the message after the coalescing window.
      this.realtime.leaveCampaign(userId, campaignId);
      this.realtime.invalidate({ kind: "user", userId }, { resource: "campaign", campaignId });
    }

    for (const userId of event.payload.lostLetterRecipientIds) {
      this.realtime.invalidate({ kind: "user", userId }, { resource: "notifications", campaignId: null });
    }
  }
}
