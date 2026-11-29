import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { campaignInvitations } from "#src/modules/campaign-invitations/domain/entities/CampaignInvitationsTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignInvitations(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(campaignInvitations).where(eq(campaignInvitations.campaignId, campaignId));
}
