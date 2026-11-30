import { and, eq, isNull, ne } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { eventOutbox } from "#core/db/schemas/eventOutbox.table";
import { campaignRuntimeState } from "#core/db/schemas/runtimeState.table";
import { campaignMemberships, campaigns } from "#src/modules/campaigns/domain/entities/CampaignsTable";

/** Accounts that still belong to the campaign, to tell them it is gone. */
export async function listPurgedCampaignMembers(tx: AppDatabase, campaignId: string): Promise<string[]> {
  const rows = await tx
    .select({ userId: campaignMemberships.userId })
    .from(campaignMemberships)
    .where(
      and(
        eq(campaignMemberships.campaignId, campaignId),
        ne(campaignMemberships.status, "REVOKED"),
        isNull(campaignMemberships.deletedAt),
      ),
    );

  return [...new Set(rows.map((row) => row.userId))];
}

/**
 * The campaign's own rows, after every module removed its part (see `CampaignPurge`): events not
 * handled yet (their subject is gone), runtime state, memberships and the campaign. Settings,
 * letters and shares go with it (cascade).
 */
export async function purgeCampaignRows(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(eventOutbox).where(eq(eventOutbox.campaignId, campaignId));
  await tx.delete(campaignRuntimeState).where(eq(campaignRuntimeState.campaignId, campaignId));
  await tx.delete(campaignMemberships).where(eq(campaignMemberships.campaignId, campaignId));
  await tx.delete(campaigns).where(eq(campaigns.id, campaignId));
}
