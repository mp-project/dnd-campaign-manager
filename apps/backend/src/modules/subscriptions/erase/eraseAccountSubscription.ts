import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { subscriptions } from "#src/modules/subscriptions/domain/entities/SubscriptionsTable";

/** Deletes a deleted account's plan. */
export async function eraseAccountSubscription(tx: AppDatabase, accountId: string): Promise<void> {
  await tx.delete(subscriptions).where(eq(subscriptions.userId, accountId));
}
