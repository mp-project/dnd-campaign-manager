import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { playlists, sounds } from "#src/modules/audio/domain/entities/AudioTables";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignAudio(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(playlists).where(eq(playlists.campaignId, campaignId));
  await tx.delete(sounds).where(eq(sounds.campaignId, campaignId));
}
