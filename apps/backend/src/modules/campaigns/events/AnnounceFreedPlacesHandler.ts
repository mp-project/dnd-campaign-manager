import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { historyChangedEventName, type HistoryChangedEvent } from "#core/history/events";
import type { CampaignsRepository } from "#src/modules/campaigns/domain/repository/CampaignsRepository";
import { CAMPAIGN_DELETED_EVENT, type CampaignDeletedEvent } from "#src/modules/campaigns/events/CampaignDeletedEvent";
import { CAMPAIGN_ENTITY_TYPE } from "#src/modules/campaigns/history/TrackedCampaign";
import type { CampaignPlanLimits } from "#src/modules/campaigns/service/CampaignPlanLimits";
import type { AppDatabase } from "#core/db/pool";

/**
 * Archiving, restoring or deleting a campaign changes how many of the owner's campaigns count
 * against the plan: at the limit another campaign becomes writable (or read-only), so the members
 * of all the owner's campaigns hear it, as after a plan change. Below the limit nothing moved.
 */
@EventHandler(historyChangedEventName(CAMPAIGN_ENTITY_TYPE), CAMPAIGN_DELETED_EVENT)
export class AnnounceFreedPlacesHandler extends AbstractEventHandler<HistoryChangedEvent | CampaignDeletedEvent> {
  constructor(
    private readonly db: AppDatabase,
    private readonly repository: CampaignsRepository,
    private readonly planLimits: CampaignPlanLimits,
  ) {
    super();
  }

  async handle(event: HistoryChangedEvent | CampaignDeletedEvent): Promise<void> {
    if (event.name === CAMPAIGN_DELETED_EVENT) {
      await this.announceAtLimit((event as CampaignDeletedEvent).payload.ownerUserId);
      return;
    }

    const { payload } = event as HistoryChangedEvent;

    if (!payload.fields.includes("archivedAt")) {
      return;
    }

    const campaign = await this.repository.findById(this.db, payload.entityId);

    if (campaign) {
      await this.announceAtLimit(campaign.ownerUserId);
    }
  }

  private async announceAtLimit(ownerUserId: string): Promise<void> {
    const active = await this.repository.listActiveOwnedRanked(this.db, [ownerUserId]);

    if (active.length >= (await this.planLimits.activeLimitOf(ownerUserId))) {
      await this.planLimits.announce(ownerUserId);
    }
  }
}
