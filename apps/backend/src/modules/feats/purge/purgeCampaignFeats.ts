import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { feats } from "#src/modules/feats/domain/entities/FeatsTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignFeats(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(feats).where(eq(feats.campaignId, campaignId));
}
