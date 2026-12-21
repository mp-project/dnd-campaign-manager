import { and, eq, inArray, isNull } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { translatedParts } from "#src/modules/assets/index";
import { actors } from "#src/modules/actors/domain/entities/ActorsTable";

/** Where the texts of a stat block lie among those of its content (monster or person). */
export const STAT_BLOCK_TEXTS = "statBlock";

export type ActorRow = typeof actors.$inferSelect;

/** Actor rows only change through the history. */
export class ActorsRepository {
  async findById(db: AppDatabase, actorId: string): Promise<ActorRow | null> {
    const [row] = await db
      .select()
      .from(actors)
      .where(and(eq(actors.id, actorId), isNull(actors.deletedAt)));

    return row ? ((await translatedParts(db, STAT_BLOCK_TEXTS, [row]))[0] ?? null) : null;
  }

  /** The actors of these assets, by asset id; assets without one are missing. */
  async findByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, ActorRow>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await db
      .select()
      .from(actors)
      .where(and(inArray(actors.assetId, [...assetIds]), isNull(actors.deletedAt)));

    return new Map((await translatedParts(db, STAT_BLOCK_TEXTS, rows)).map((row) => [row.assetId, row]));
  }
}
