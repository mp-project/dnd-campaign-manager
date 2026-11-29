import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { itemInstanceKnowledge, itemInstances, items } from "#src/modules/items/domain/entities/ItemsTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignItems(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(itemInstanceKnowledge).where(eq(itemInstanceKnowledge.campaignId, campaignId));
  await tx.delete(itemInstances).where(eq(itemInstances.campaignId, campaignId));
  await tx.delete(items).where(eq(items.campaignId, campaignId));
}
