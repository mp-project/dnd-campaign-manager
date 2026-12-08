import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { monsters } from "#src/modules/monsters/domain/entities/MonstersTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignMonsters(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(monsters).where(eq(monsters.campaignId, campaignId));
}
