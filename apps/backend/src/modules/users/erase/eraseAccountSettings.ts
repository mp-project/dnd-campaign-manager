import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { userSettings } from "#src/modules/users/domain/entities/UsersTable";

/** Deletes a deleted account's settings. */
export async function eraseAccountSettings(tx: AppDatabase, accountId: string): Promise<void> {
  await tx.delete(userSettings).where(eq(userSettings.userId, accountId));
}
