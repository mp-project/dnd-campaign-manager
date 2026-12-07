import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { locations } from "#src/modules/locations/domain/entities/LocationsTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignLocations(tx: AppDatabase, campaignId: string): Promise<void> {
  // Places point at their parents; dropping the links first lets one statement delete them all.
  await tx.update(locations).set({ parentId: null }).where(eq(locations.campaignId, campaignId));
  await tx.delete(locations).where(eq(locations.campaignId, campaignId));
}
