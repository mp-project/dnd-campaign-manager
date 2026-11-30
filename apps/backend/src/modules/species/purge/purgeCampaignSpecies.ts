import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { speciesVariants, species } from "#src/modules/species/domain/entities/SpeciesTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignSpecies(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(speciesVariants).where(eq(speciesVariants.campaignId, campaignId));
  await tx.delete(species).where(eq(species.campaignId, campaignId));
}
