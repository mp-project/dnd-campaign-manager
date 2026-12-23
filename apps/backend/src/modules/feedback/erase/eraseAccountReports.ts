import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { feedbackReports } from "#src/modules/feedback/domain/entities/FeedbackReportsTable";

/**
 * Deletes a deleted account's reports to the team; their screenshots and attachments are swept as
 * orphans by `feedback.cleanup`. Reports it handled as an administrator lose the name.
 */
export async function eraseAccountReports(tx: AppDatabase, accountId: string): Promise<void> {
  await tx.delete(feedbackReports).where(eq(feedbackReports.userId, accountId));
  await tx.update(feedbackReports).set({ resolvedBy: null }).where(eq(feedbackReports.resolvedBy, accountId));
}
