import { eq, inArray } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { assetRulesets, assets, assetTranslations } from "#src/modules/assets/domain/entities/AssetsTable";

/**
 * Deletes the campaign's assets for good (see `CampaignPurge`), after the modules built on them
 * removed their rows. Their references go with them (cascade), shares of them as well.
 */
export async function purgeCampaignAssets(tx: AppDatabase, campaignId: string): Promise<void> {
  const ofCampaign = tx.select({ id: assets.id }).from(assets).where(eq(assets.campaignId, campaignId));

  await tx.delete(assetRulesets).where(inArray(assetRulesets.assetId, ofCampaign));
  await tx.delete(assetTranslations).where(eq(assetTranslations.campaignId, campaignId));
  await tx.delete(assets).where(eq(assets.campaignId, campaignId));
}
