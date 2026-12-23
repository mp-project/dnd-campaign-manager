import { and, eq, inArray } from "drizzle-orm";

import type { AccountErasureAfterCommit } from "#core/account/accountErasure";
import type { AppDatabase } from "#core/db/pool";
import type { RealtimeBroker } from "#core/realtime/broker";
import {
  campaignMemberships,
  campaignSupportAccesses,
  keptCampaigns,
} from "#src/modules/campaigns/domain/entities/CampaignsTable";

/**
 * Ends a deleted account's memberships in other campaigns (the rows stay, revoked, so the
 * campaign's history keeps its anonymous author) and drops its campaign choices and support
 * visits. Once committed, those campaigns reload their members and what the account's characters
 * and notes took with them.
 */
export function accountMembershipsErasure(realtime: RealtimeBroker) {
  return async (tx: AppDatabase, accountId: string): Promise<AccountErasureAfterCommit> => {
    const now = new Date();
    const ended = await tx
      .update(campaignMemberships)
      .set({ status: "REVOKED", revokedAt: now, revokedBy: accountId, updatedAt: now, updatedBy: accountId })
      .where(and(eq(campaignMemberships.userId, accountId), inArray(campaignMemberships.status, ["PENDING", "ACTIVE"])))
      .returning({ campaignId: campaignMemberships.campaignId });

    await tx.delete(keptCampaigns).where(eq(keptCampaigns.ownerUserId, accountId));
    await tx.delete(campaignSupportAccesses).where(eq(campaignSupportAccesses.adminId, accountId));

    return async () => {
      for (const campaignId of new Set(ended.map((membership) => membership.campaignId))) {
        realtime.invalidate({ kind: "campaignEditors", campaignId }, { resource: "campaign-memberships", campaignId });
        realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "characters", campaignId });
        realtime.invalidate({ kind: "campaignMembers", campaignId }, { resource: "notes", campaignId });
      }
    };
  };
}
