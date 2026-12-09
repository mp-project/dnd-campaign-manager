import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { factions } from "#src/modules/factions/domain/entities/FactionsTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignFactions(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(factions).where(eq(factions.campaignId, campaignId));
}
