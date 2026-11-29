import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { assetLinks } from "#src/modules/asset-links/domain/entities/AssetLinksTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignAssetLinks(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(assetLinks).where(eq(assetLinks.campaignId, campaignId));
}
