import { eq } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { notes } from "#src/modules/notes/domain/entities/NotesTable";

/** Deletes the module's rows of a campaign that is deleted for good (see `CampaignPurge`). */
export async function purgeCampaignNotes(tx: AppDatabase, campaignId: string): Promise<void> {
  await tx.delete(notes).where(eq(notes.campaignId, campaignId));
}
