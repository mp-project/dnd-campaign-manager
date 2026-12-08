import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { npcs } from "#src/modules/npcs/domain/entities/NpcsTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignNpcs(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(npcs).where(eq(npcs.campaignId, campaignId));
}
