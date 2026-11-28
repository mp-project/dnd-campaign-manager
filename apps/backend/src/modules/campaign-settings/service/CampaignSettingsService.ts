import type { AppDatabase } from "#core/db/pool";
import { campaignRoleOf } from "#core/content/viewer";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { CampaignSettingsRepository } from "#src/modules/campaign-settings/domain/repository/CampaignSettingsRepository";
import { createTrackedCampaignSettings } from "#src/modules/campaign-settings/history/TrackedCampaignSettings";

/** Shared logic of the settings use cases: the row of a campaign and its history rules. */
export class CampaignSettingsService {
  readonly trackedSettings;

  constructor(
    public readonly db: AppDatabase,
    public readonly repository: CampaignSettingsRepository,
    public readonly campaigns: CampaignsModuleDependencies,
  ) {
    this.trackedSettings = createTrackedCampaignSettings({
      resolveRole: async (campaignId, actorId, db) =>
        campaignRoleOf(await this.campaigns.service.findCampaignRole(campaignId, actorId, db)),
      assertCampaignWritable: (campaignId, db) => this.campaigns.service.assertWritable(campaignId, db),
    });
  }
}
