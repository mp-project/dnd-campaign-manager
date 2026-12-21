import type { CampaignAccessPort, CampaignRoleFacts } from "#core/campaign/campaignAccess";
import type { AppDatabase } from "#core/db/pool";
import type { CampaignsRepository } from "#src/modules/campaigns/domain/repository/CampaignsRepository";

/** The campaigns module's answer to other modules' campaign lookups (`CampaignAccessPort`). */
export class CampaignAccess implements CampaignAccessPort {
  constructor(private readonly repository: CampaignsRepository) {}

  async findCampaignRole(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRoleFacts | null> {
    const campaign = await this.repository.findMembershipCampaign(db, campaignId);

    if (!campaign) {
      return null;
    }

    if (campaign.ownerUserId === actorId) {
      return { campaignId: campaign.id, rulesetId: campaign.rulesetId, kind: campaign.kind, role: "EDITOR", isOwner: true };
    }

    const membership = await this.repository.findMembership(db, campaignId, actorId);

    return {
      campaignId: campaign.id,
      rulesetId: campaign.rulesetId,
      kind: campaign.kind,
      role: membership?.role ?? null,
      isOwner: false,
    };
  }

  async findKind(campaignId: string, db: AppDatabase): Promise<CampaignRoleFacts["kind"] | null> {
    return (await this.repository.findMembershipCampaign(db, campaignId))?.kind ?? null;
  }

  async findRulesetId(campaignId: string, db: AppDatabase): Promise<string | null> {
    return (await this.repository.findMembershipCampaign(db, campaignId))?.rulesetId ?? null;
  }

  findRulesetIds(campaignIds: readonly string[], db: AppDatabase): Promise<Map<string, string>> {
    return this.repository.listRulesetIds(db, campaignIds);
  }
}
