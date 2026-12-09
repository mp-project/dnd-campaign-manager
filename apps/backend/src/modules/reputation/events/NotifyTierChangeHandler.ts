import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import { EventHandler } from "#core/events/EventHandler";
import { toShortId } from "#core/text/shortId";
import type { AssetsModuleDependencies } from "#src/modules/assets/index";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { NotificationsModuleDependencies } from "#src/modules/notifications/index";
import type { ReputationTierChangedEvent } from "#src/modules/reputation/events/ReputationTierChangedEvent";
import { tierChangedPush } from "#src/modules/reputation/events/tierChangedPush";
import type { ReputationService } from "#src/modules/reputation/service/ReputationService";

/**
 * A change moved the group's reputation with something into another tier: the game master gets a
 * short push message leading to the account, unless they made the change themselves (they saw it
 * in the app) or switched this kind off. Decided when the worker runs: nothing while the campaign no
 * longer keeps a reputation. A repeated run may push twice; push is a hint and fails quietly, so
 * runs repeat only when a lookup failed before anything was sent.
 */
@EventHandler("reputation.account.tierChanged", { durable: true })
export class NotifyTierChangeHandler extends AbstractEventHandler<ReputationTierChangedEvent> {
  constructor(
    private readonly reputation: ReputationService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
    private readonly assets: AssetsModuleDependencies["service"],
    private readonly notifications: NotificationsModuleDependencies["service"],
  ) {
    super();
  }

  async handle(event: ReputationTierChangedEvent): Promise<void> {
    if (!event.campaignId) return;

    const campaign = await this.campaigns.messageFactsOf(event.campaignId);
    if (!campaign || campaign.ownerUserId === event.actorId) return;
    if (!(await this.reputation.isEnabled(event.campaignId))) return;

    const subject = (await this.assets.findMany([event.payload.subjectAssetId])).get(event.payload.subjectAssetId);
    if (!subject) return;

    const path = `/k/${toShortId(event.campaignId)}-${campaign.slug}/welt/ruf/${toShortId(event.payload.accountId)}`;
    await this.notifications.pushHint(
      campaign.ownerUserId,
      "reputationTierChanged",
      (locale) =>
        tierChangedPush({
          subjectName: subject.title,
          campaignName: campaign.name,
          fromTier: event.payload.fromTier,
          toTier: event.payload.toTier,
          locale,
        }),
      path,
    );
  }
}
