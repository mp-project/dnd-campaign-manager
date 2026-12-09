import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { quests } from "#src/modules/quests/domain/entities/QuestsTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignQuests(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(quests).where(eq(quests.campaignId, campaignId));
}
