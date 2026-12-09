import { and, eq, inArray, isNull } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { actors } from "#src/modules/actors/domain/entities/ActorsTable";

export type ActorRow = typeof actors.$inferSelect;

/** Actor rows only change through the history. */
export class ActorsRepository {
  async findById(db: AppDatabase, actorId: string): Promise<ActorRow | null> {
    const [row] = await db
      .select()
      .from(actors)
      .where(and(eq(actors.id, actorId), isNull(actors.deletedAt)));

    return row ?? null;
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

    return new Map(rows.map((row) => [row.assetId, row]));
  }
}
