import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import {
  storylines,
  storylineSectionPositions,
  storylineSections,
} from "#src/modules/storylines/domain/entities/StorylinesTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignStorylines(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(storylineSectionPositions).where(eq(storylineSectionPositions.campaignId, campaignId));
  await tx.delete(storylineSections).where(eq(storylineSections.campaignId, campaignId));
  await tx.delete(storylines).where(eq(storylines.campaignId, campaignId));
}
