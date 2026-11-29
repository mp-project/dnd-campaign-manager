import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { spells, spellLists } from "#src/modules/spells/domain/entities/SpellsTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignSpells(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(spells).where(eq(spells.campaignId, campaignId));
  await tx.delete(spellLists).where(eq(spellLists.campaignId, campaignId));
}
