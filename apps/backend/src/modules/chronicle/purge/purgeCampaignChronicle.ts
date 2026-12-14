import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { chronicleEntries } from "#src/modules/chronicle/domain/entities/ChronicleEntriesTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignChronicle(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(chronicleEntries).where(eq(chronicleEntries.campaignId, campaignId));
}
