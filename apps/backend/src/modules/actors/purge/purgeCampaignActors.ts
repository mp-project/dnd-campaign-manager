import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { actors } from "#src/modules/actors/domain/entities/ActorsTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignActors(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(actors).where(eq(actors.campaignId, campaignId));
}
