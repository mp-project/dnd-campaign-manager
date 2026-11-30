import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { assetTags, tags } from "#src/modules/tags/domain/entities/TagsTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignTags(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(assetTags).where(eq(assetTags.campaignId, campaignId));
  await tx.delete(tags).where(eq(tags.campaignId, campaignId));
}
