import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import type { CampaignPlanLimits } from "#src/modules/campaigns/service/CampaignPlanLimits";
import { PLAN_CHANGED_EVENT, type PlanChangedEvent } from "#src/modules/subscriptions/index";

/** Another plan may make campaigns of the account read-only or writable again: their members hear it. */
@EventHandler(PLAN_CHANGED_EVENT)
export class PublishPlanChangesHandler extends AbstractEventHandler<PlanChangedEvent> {
  constructor(private readonly planLimits: CampaignPlanLimits) {
    super();
  }

  async handle(event: PlanChangedEvent): Promise<void> {
    await this.planLimits.announce(event.payload.accountId);
  }
}
