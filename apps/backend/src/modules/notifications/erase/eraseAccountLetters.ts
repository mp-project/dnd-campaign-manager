import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { notifications } from "#src/modules/notifications/domain/entities/NotificationsTable";

/** Deletes a deleted account's letters. */
export async function eraseAccountLetters(tx: AppDatabase, accountId: string): Promise<void> {
  await tx.delete(notifications).where(eq(notifications.userId, accountId));
}
