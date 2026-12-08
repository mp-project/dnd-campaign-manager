import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import type { HistoryChangedEvent } from "#core/history/events";
import type { CampaignInvitationsService } from "#src/modules/campaign-invitations/service/CampaignInvitationsService";

/**
 * A campaign that was archived (also by undoing its restoring) can't take members: its pending
 * invitations are taken back and their letters deleted. Durable, since the history records the
 * event in the outbox; repeating it finds nothing pending.
 */
@EventHandler("history.campaign.changed", { durable: true })
export class CloseInvitationsOfArchivedCampaignHandler extends AbstractEventHandler<HistoryChangedEvent> {
  constructor(private readonly invitations: CampaignInvitationsService) {
    super();
  }

  async handle(event: HistoryChangedEvent): Promise<void> {
    if (!event.payload.fields.includes("archivedAt")) return;
    await this.invitations.closeForReadOnlyCampaigns([event.payload.entityId], event.payload.actorId);
  }
}
