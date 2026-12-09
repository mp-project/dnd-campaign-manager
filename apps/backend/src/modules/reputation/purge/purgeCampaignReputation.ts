import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { reputationAccounts, reputationEntries } from "#src/modules/reputation/domain/entities/ReputationTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignReputation(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(reputationEntries).where(eq(reputationEntries.campaignId, campaignId));
  await tx.delete(reputationAccounts).where(eq(reputationAccounts.campaignId, campaignId));
}
