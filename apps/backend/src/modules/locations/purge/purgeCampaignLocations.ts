import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { locationMarkers, locationPositions } from "#src/modules/locations/domain/entities/LocationMapTables";
import { locations } from "#src/modules/locations/domain/entities/LocationsTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignLocations(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(locationMarkers).where(eq(locationMarkers.campaignId, campaignId));
  await tx.delete(locationPositions).where(eq(locationPositions.campaignId, campaignId));
  // Places point at their parents; dropping the links first lets one statement delete them all.
  await tx.update(locations).set({ parentId: null }).where(eq(locations.campaignId, campaignId));
  await tx.delete(locations).where(eq(locations.campaignId, campaignId));
}
