import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { campaignFlags } from "#src/modules/campaign-state/domain/entities/CampaignFlagsTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignState(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(campaignFlags).where(eq(campaignFlags.campaignId, campaignId));
}
