import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { subclasses } from "#src/modules/subclasses/domain/entities/SubclassesTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignSubclasses(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(subclasses).where(eq(subclasses.campaignId, campaignId));
}
