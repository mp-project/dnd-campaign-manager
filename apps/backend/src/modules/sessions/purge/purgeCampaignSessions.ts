import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { sessionResponses, sessions } from "#src/modules/sessions/domain/entities/SessionsTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignSessions(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(sessionResponses).where(eq(sessionResponses.campaignId, campaignId));
  await tx.delete(sessions).where(eq(sessions.campaignId, campaignId));
}
