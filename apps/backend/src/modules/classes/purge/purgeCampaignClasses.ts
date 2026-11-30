import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { classes } from "#src/modules/classes/domain/entities/ClassesTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignClasses(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(classes).where(eq(classes.campaignId, campaignId));
}
