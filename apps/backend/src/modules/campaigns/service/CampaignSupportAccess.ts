import type { SystemRole } from "#core/permissions/roles";
import type { CacheStore } from "#core/cache/index";
import type { AppDatabase } from "#core/db/pool";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import { isSysAdminRole } from "#core/permissions/roles";
import type { CampaignsRepository } from "#src/modules/campaigns/domain/repository/CampaignsRepository";

/** One record per administrator, campaign and `editing` within this time. */
const NOTE_EVERY_SECONDS = 60 * 60;

/**
 * Administrators' support view of campaigns they don't belong to (`#core/campaign/supportView`):
 * who sees one, and the record of who opened which campaign when.
 */
export class CampaignSupportAccess {
  constructor(
    private readonly db: AppDatabase,
    private readonly repository: CampaignsRepository,
    private readonly cache: CacheStore,
  ) {}

  async supportViewOf(campaignId: string, actor: { actorId: string | null; systemRole: SystemRole }): Promise<boolean> {
    if (!actor.actorId || !isSysAdminRole(actor.systemRole)) return false;
    const campaign = await this.repository.findById(this.db, campaignId);
    if (!campaign || campaign.kind !== "CAMPAIGN") return false;
    const access = await this.repository.resolveCampaignAccess({ db: this.db, campaignId, actorId: actor.actorId });
    return !access?.membershipActive;
  }

  async noteSupportAccess(campaignId: string, adminId: string, editing: boolean): Promise<void> {
    const key = `campaigns:support:${adminId}:${campaignId}:${editing ? "edit" : "read"}`;
    // An unreachable cache misses: the access is recorded once more rather than lost.
    if (await this.cache.get<boolean>(key)) return;
    await this.cache.set(key, true, { ttlSeconds: NOTE_EVERY_SECONDS });
    await this.repository.createSupportAccess(this.db, { campaignId, adminId, editing });
    logEvent(LOG_EVENTS.campaign.supportOpened, { id: campaignId, editing });
  }
}
