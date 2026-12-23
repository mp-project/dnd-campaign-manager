import { eq, inArray } from "drizzle-orm";

import type { AccountErasure } from "#core/account/accountErasure";
import type { AppDatabase } from "#core/db/pool";
import { characterStates } from "#src/modules/characters/domain/entities/CharacterStateTable";
import { characters } from "#src/modules/characters/domain/entities/CharactersTable";

/**
 * Deletes the characters a deleted account plays in other campaigns for good, with what they carry
 * and their history: a character belongs to its player's campaign membership.
 */
export function accountCharactersErasure(erasure: AccountErasure) {
  return async (tx: AppDatabase, accountId: string): Promise<void> => {
    const played = await tx
      .select({ id: characters.id, assetId: characters.assetId })
      .from(characters)
      .where(eq(characters.playerId, accountId));

    if (played.length === 0) return;

    const ids = played.map((character) => character.id);

    await tx.delete(characterStates).where(inArray(characterStates.characterId, ids));
    await tx.delete(characters).where(inArray(characters.id, ids));
    await erasure.removeAssets(tx, played.map((character) => character.assetId));
  };
}
