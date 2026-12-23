import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { sessionResponses } from "#src/modules/sessions/domain/entities/SessionsTable";

/** Deletes a deleted account's answers to sessions of other campaigns. */
export async function eraseAccountSessionResponses(tx: AppDatabase, accountId: string): Promise<void> {
  await tx.delete(sessionResponses).where(eq(sessionResponses.userId, accountId));
}
