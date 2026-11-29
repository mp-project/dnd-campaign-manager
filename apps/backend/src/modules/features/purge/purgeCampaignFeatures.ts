import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { features } from "#src/modules/features/domain/entities/FeaturesTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignFeatures(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(features).where(eq(features.campaignId, campaignId));
}
