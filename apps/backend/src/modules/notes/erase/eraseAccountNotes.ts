import { eq, inArray } from "drizzle-orm";

import type { AccountErasure } from "#core/account/accountErasure";
import type { AppDatabase } from "#core/db/pool";
import { assets } from "#src/modules/assets/domain/entities/AssetsTable";
import { notes } from "#src/modules/notes/domain/entities/NotesTable";

/** Deletes the notes a deleted account wrote in other campaigns for good, with their history. */
export function accountNotesErasure(erasure: AccountErasure) {
  return async (tx: AppDatabase, accountId: string): Promise<void> => {
    const written = await tx
      .select({ id: notes.id, assetId: notes.assetId })
      .from(notes)
      .innerJoin(assets, eq(assets.id, notes.assetId))
      .where(eq(assets.createdBy, accountId));

    if (written.length === 0) return;

    await tx.delete(notes).where(inArray(notes.id, written.map((note) => note.id)));
    await erasure.removeAssets(tx, written.map((note) => note.assetId));
  };
}
