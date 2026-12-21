import { and, eq, inArray, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { EMPTY_CHARACTER_STATE, storedStateOf, type StoredCharacterState } from "#src/modules/characters/domain/CharacterState";
import { assets } from "#src/modules/assets/index";
import { characterStates } from "#src/modules/characters/domain/entities/CharacterStateTable";

export type CharacterStateRow = typeof characterStates.$inferSelect;

export class CharacterStateRepository {
  async findByCharacterIds(db: AppDatabase, characterIds: readonly string[]): Promise<Map<string, CharacterStateRow>> {
    if (characterIds.length === 0) return new Map();
    const rows = await db.select().from(characterStates).where(inArray(characterStates.characterId, [...characterIds]));
    return new Map(rows.map((row) => [row.characterId, { ...row, state: storedStateOf(row.state) }]));
  }

  /**
   * Whether the character's asset is archived, share-locked until the action ends, so an archiving
   * at the same time waits for the change (or the change sees it archived).
   */
  async isArchived(tx: AppDatabase, assetId: string): Promise<boolean> {
    const [row] = await tx.select({ status: assets.status }).from(assets).where(eq(assets.id, assetId)).for("share");
    return row?.status === "ARCHIVED";
  }

  /** The state row locked for the change; created empty on the character's first change. */
  async lockForChange(tx: AppDatabase, input: { characterId: string; campaignId: string }): Promise<CharacterStateRow> {
    await tx
      .insert(characterStates)
      .values({ characterId: input.characterId, campaignId: input.campaignId, state: EMPTY_CHARACTER_STATE, version: 0 })
      .onConflictDoNothing();
    const [row] = await tx
      .select()
      .from(characterStates)
      .where(and(eq(characterStates.characterId, input.characterId), eq(characterStates.campaignId, input.campaignId)))
      .for("update");
    const locked = row as CharacterStateRow;
    return { ...locked, state: storedStateOf(locked.state) };
  }

  /** The state of a character taken over from an export, replacing what is there. */
  async put(db: AppDatabase, input: { characterId: string; campaignId: string; state: StoredCharacterState; actorId: string | null }): Promise<void> {
    await db
      .insert(characterStates)
      .values({ characterId: input.characterId, campaignId: input.campaignId, state: input.state, version: 1, updatedBy: input.actorId })
      .onConflictDoUpdate({
        target: characterStates.characterId,
        set: { state: input.state, version: sql`${characterStates.version} + 1`, updatedAt: new Date(), updatedBy: input.actorId },
      });
  }

  async update(tx: AppDatabase, input: { characterId: string; state: StoredCharacterState; actorId: string }): Promise<CharacterStateRow> {
    const [row] = await tx
      .update(characterStates)
      .set({ state: input.state, version: sql`${characterStates.version} + 1`, updatedAt: new Date(), updatedBy: input.actorId })
      .where(eq(characterStates.characterId, input.characterId))
      .returning();
    return row as CharacterStateRow;
  }
}
