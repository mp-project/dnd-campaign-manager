import { and, asc, desc, eq, isNotNull, isNull, type SQL, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { gameTableArrivals, gameTableRuns, gameTableVisits } from "#src/modules/game-table/domain/entities/GameTableTables";
import { assets } from "#src/modules/assets/domain/entities/AssetsTable";
import { sessions } from "#src/modules/sessions/domain/entities/SessionsTable";

export type GameTableRunRow = typeof gameTableRuns.$inferSelect;
export type GameTableVisitRow = typeof gameTableVisits.$inferSelect;
type GameTableArrivalRow = typeof gameTableArrivals.$inferSelect;

type NewVisit = Omit<typeof gameTableVisits.$inferInsert, "id" | "sequence">;

/** Runs, the playthrough and arrivals; all live state without history, written here directly. */
export class GameTableRepository {
  /**
   * A select of the content the players' board of the campaign's running session shows (none or
   * one). Never a scene: its name is the game master's, the board shows of it only its text read aloud.
   */
  shownAssetIds(campaignId: string): SQL {
    return sql`select ${gameTableRuns.shownAssetId} as id from ${gameTableRuns}
      inner join ${sessions} on ${sessions.id} = ${gameTableRuns.sessionId}
      inner join ${assets} on ${assets.id} = ${gameTableRuns.shownAssetId}
      where ${gameTableRuns.campaignId} = ${campaignId} and ${sessions.state} = 'RUNNING'
        and ${assets.assetType} <> 'STORYLINE_SECTION'`;
  }

  async findRun(db: AppDatabase, sessionId: string): Promise<GameTableRunRow | null> {
    const [row] = await db.select().from(gameTableRuns).where(eq(gameTableRuns.sessionId, sessionId));

    return row ?? null;
  }

  /** The run of a session started now; one whose start was taken back begins anew. */
  async createRun(db: AppDatabase, row: { sessionId: string; campaignId: string; presentUserIds: string[] }): Promise<void> {
    await db
      .insert(gameTableRuns)
      .values(row)
      .onConflictDoUpdate({
        target: gameTableRuns.sessionId,
        set: { presentUserIds: row.presentUserIds, pausedAt: null, pausedMs: 0, shownAssetId: null, shownMediaId: null, shownVariantKey: null, shownAt: null },
      });
  }

  async updateRun(
    db: AppDatabase,
    sessionId: string,
    set: Partial<Pick<GameTableRunRow, "presentUserIds" | "pausedAt" | "pausedMs" | "shownAssetId" | "shownMediaId" | "shownVariantKey" | "shownAt">>,
  ): Promise<void> {
    await db.update(gameTableRuns).set(set).where(eq(gameTableRuns.sessionId, sessionId));
  }

  async deleteRun(db: AppDatabase, sessionId: string): Promise<void> {
    await db.delete(gameTableRuns).where(eq(gameTableRuns.sessionId, sessionId));
  }

  /** The campaign's playthrough in the order it happened. */
  async listVisits(db: AppDatabase, campaignId: string): Promise<GameTableVisitRow[]> {
    return db
      .select()
      .from(gameTableVisits)
      .where(eq(gameTableVisits.campaignId, campaignId))
      .orderBy(asc(gameTableVisits.sequence));
  }

  async findVisit(db: AppDatabase, campaignId: string, visitId: string): Promise<GameTableVisitRow | null> {
    const [row] = await db
      .select()
      .from(gameTableVisits)
      .where(and(eq(gameTableVisits.campaignId, campaignId), eq(gameTableVisits.id, visitId)));

    return row ?? null;
  }

  async findCurrentVisit(db: AppDatabase, campaignId: string): Promise<GameTableVisitRow | null> {
    const [row] = await db
      .select()
      .from(gameTableVisits)
      .where(and(eq(gameTableVisits.campaignId, campaignId), isNull(gameTableVisits.leftAt)));

    return row ?? null;
  }

  /** The scene left last, which taking back free play returns to. */
  async findLastVisit(db: AppDatabase, campaignId: string): Promise<GameTableVisitRow | null> {
    const [row] = await db
      .select()
      .from(gameTableVisits)
      .where(eq(gameTableVisits.campaignId, campaignId))
      .orderBy(desc(gameTableVisits.sequence))
      .limit(1);

    return row ?? null;
  }

  async createVisit(db: AppDatabase, row: NewVisit): Promise<GameTableVisitRow> {
    const [created] = await db.insert(gameTableVisits).values(row).returning();

    return created as GameTableVisitRow;
  }

  async updateVisit(
    db: AppDatabase,
    visitId: string,
    set: Partial<Pick<GameTableVisitRow, "outcomeKey" | "doneStepKeys" | "appliedEffectKeys" | "leftAt">>,
  ): Promise<void> {
    await db.update(gameTableVisits).set(set).where(eq(gameTableVisits.id, visitId));
  }

  async deleteVisit(db: AppDatabase, visitId: string): Promise<void> {
    await db.delete(gameTableVisits).where(eq(gameTableVisits.id, visitId));
  }

  /** Where each character is now: its newest arrival. */
  async listWhereabouts(db: AppDatabase, campaignId: string): Promise<GameTableArrivalRow[]> {
    return db
      .selectDistinctOn([gameTableArrivals.characterAssetId])
      .from(gameTableArrivals)
      .where(eq(gameTableArrivals.campaignId, campaignId))
      .orderBy(gameTableArrivals.characterAssetId, desc(gameTableArrivals.sequence));
  }

  /** Every place and character that was there, with the last arrival, newest first. */
  async listVisitedPlaces(
    db: AppDatabase,
    campaignId: string,
  ): Promise<{ locationAssetId: string; characterAssetId: string; arrivedAt: Date }[]> {
    const rows = await db
      .selectDistinctOn([gameTableArrivals.locationAssetId, gameTableArrivals.characterAssetId], {
        locationAssetId: gameTableArrivals.locationAssetId,
        characterAssetId: gameTableArrivals.characterAssetId,
        arrivedAt: gameTableArrivals.arrivedAt,
      })
      .from(gameTableArrivals)
      .where(and(eq(gameTableArrivals.campaignId, campaignId), isNotNull(gameTableArrivals.locationAssetId)))
      .orderBy(gameTableArrivals.locationAssetId, gameTableArrivals.characterAssetId, desc(gameTableArrivals.sequence));

    return rows
      .flatMap((row) => (row.locationAssetId ? [{ ...row, locationAssetId: row.locationAssetId }] : []))
      .sort((a, b) => b.arrivedAt.getTime() - a.arrivedAt.getTime());
  }

  async createArrivals(db: AppDatabase, rows: (typeof gameTableArrivals.$inferInsert)[]): Promise<void> {
    if (rows.length > 0) await db.insert(gameTableArrivals).values(rows);
  }
}
