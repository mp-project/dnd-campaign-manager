import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { gameTableArrivals, gameTableRuns, gameTableVisits } from "#src/modules/game-table/domain/entities/GameTableTables";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignGameTable(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(gameTableArrivals).where(eq(gameTableArrivals.campaignId, campaignId));
  await tx.delete(gameTableVisits).where(eq(gameTableVisits.campaignId, campaignId));
  await tx.delete(gameTableRuns).where(eq(gameTableRuns.campaignId, campaignId));
}
