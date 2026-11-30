import { and, eq, isNull } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import {
  campaignSettings,
  type CampaignSettingsRow,
} from "#src/modules/campaign-settings/domain/entities/CampaignSettingsTable";

/** Reads only; writes go through the history (`TrackedCampaignSettings`). */
export class CampaignSettingsRepository {
  async findByCampaign(db: AppDatabase, campaignId: string): Promise<CampaignSettingsRow | null> {
    const [row] = await db
      .select()
      .from(campaignSettings)
      .where(and(eq(campaignSettings.campaignId, campaignId), isNull(campaignSettings.deletedAt)))
      .limit(1);

    return row ?? null;
  }
}
