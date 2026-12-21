import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { encounters } from "#src/modules/encounters/domain/entities/EncountersTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignEncounters(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(encounters).where(eq(encounters.campaignId, campaignId));
}
