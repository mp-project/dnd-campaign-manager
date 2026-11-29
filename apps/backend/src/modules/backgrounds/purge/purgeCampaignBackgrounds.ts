import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { backgrounds } from "#src/modules/backgrounds/domain/entities/BackgroundsTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignBackgrounds(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(backgrounds).where(eq(backgrounds.campaignId, campaignId));
}
