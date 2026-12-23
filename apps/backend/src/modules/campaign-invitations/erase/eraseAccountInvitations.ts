import { eq, or } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { campaignInvitations } from "#src/modules/campaign-invitations/domain/entities/CampaignInvitationsTable";
import { users } from "#src/modules/users/domain/entities/UsersTable";

/**
 * Deletes every invitation of a deleted account in other campaigns: to it (by tag or to its
 * address, open or answered) and those it sent as an editor.
 */
export async function eraseAccountInvitations(tx: AppDatabase, accountId: string): Promise<void> {
  const address = tx.select({ email: users.email }).from(users).where(eq(users.id, accountId));

  await tx
    .delete(campaignInvitations)
    .where(
      or(
        eq(campaignInvitations.targetUserId, accountId),
        eq(campaignInvitations.acceptedBy, accountId),
        eq(campaignInvitations.invitedBy, accountId),
        eq(campaignInvitations.email, address),
      ),
    );
}
