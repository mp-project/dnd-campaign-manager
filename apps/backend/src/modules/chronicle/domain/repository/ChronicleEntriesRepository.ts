import { and, desc, eq, ilike, inArray, isNull, lt, or, type SQL, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { escapeLike } from "#core/db/escapeLike";
import { assets } from "#src/modules/assets/index";
import {
  chronicleEntries,
  type ChronicleEntryKind,
  type ChronicleEntryRow,
} from "#src/modules/chronicle/domain/entities/ChronicleEntriesTable";

export type { ChronicleEntryRow };

type ChronicleListFilter = {
  campaignId: string;
  /** A session's entries, or (`none`) those between the sessions. */
  sessionId?: string | "none" | undefined;
  kinds?: readonly ChronicleEntryKind[] | undefined;
  openThreads?: boolean | undefined;
  q?: string | undefined;
  /** What a player may read (see `playerWhere`); none for game master and editors. */
  readable?: SQL | undefined;
  /** Entries before this one (newest first: `occurredAt`, then id). */
  before?: { occurredAt: Date; id: string } | undefined;
  limit: number;
};

export type NewChronicleEntry = typeof chronicleEntries.$inferInsert;

export class ChronicleEntriesRepository {
  async list(db: AppDatabase, filter: ChronicleListFilter): Promise<ChronicleEntryRow[]> {
    const conditions: (SQL | undefined)[] = [
      eq(chronicleEntries.campaignId, filter.campaignId),
      isNull(chronicleEntries.deletedAt),
      filter.sessionId === "none"
        ? isNull(chronicleEntries.sessionId)
        : filter.sessionId
          ? eq(chronicleEntries.sessionId, filter.sessionId)
          : undefined,
      filter.kinds && filter.kinds.length > 0 ? inArray(chronicleEntries.kind, [...filter.kinds]) : undefined,
      filter.openThreads === undefined
        ? undefined
        : filter.openThreads
          ? and(eq(chronicleEntries.openThread, true), isNull(chronicleEntries.resolvedAt))
          : or(eq(chronicleEntries.openThread, false), sql`${chronicleEntries.resolvedAt} is not null`),
      filter.q ? ilike(chronicleEntries.text, `%${escapeLike(filter.q)}%`) : undefined,
      filter.readable,
      filter.before
        ? or(
            lt(chronicleEntries.occurredAt, filter.before.occurredAt),
            and(eq(chronicleEntries.occurredAt, filter.before.occurredAt), lt(chronicleEntries.id, filter.before.id)),
          )
        : undefined,
    ];

    return db
      .select()
      .from(chronicleEntries)
      .where(and(...conditions))
      .orderBy(desc(chronicleEntries.occurredAt), desc(chronicleEntries.id))
      .limit(filter.limit);
  }

  /**
   * What a player reads: entries shown to players (all, or them by name) whose subject, if any, they
   * read (`readableAsset`: the content access's condition on `assets`).
   */
  playerWhere(userId: string, readableAsset: SQL): SQL {
    return and(
      eq(chronicleEntries.visibility, "PLAYERS"),
      sql`(${chronicleEntries.visibleTo} is null or ${userId}::uuid = any(${chronicleEntries.visibleTo}))`,
      sql`(${chronicleEntries.subjectAssetId} is null or exists (select 1 from ${assets}
        where ${assets.id} = ${chronicleEntries.subjectAssetId} and ${assets.deletedAt} is null and ${readableAsset}))`,
    ) as SQL;
  }

  async findInCampaign(db: AppDatabase, campaignId: string, entryId: string): Promise<ChronicleEntryRow | null> {
    const [row] = await db
      .select()
      .from(chronicleEntries)
      .where(
        and(
          eq(chronicleEntries.id, entryId),
          eq(chronicleEntries.campaignId, campaignId),
          isNull(chronicleEntries.deletedAt),
        ),
      );

    return row ?? null;
  }

  /** Writes a new entry; null when the event it records has one already. */
  async create(db: AppDatabase, values: NewChronicleEntry): Promise<ChronicleEntryRow | null> {
    const [row] = await db.insert(chronicleEntries).values(values).onConflictDoNothing().returning();

    return row ?? null;
  }

  /** Changes an entry at the version the writer saw; null when it changed meanwhile or is gone. */
  async update(
    db: AppDatabase,
    entryId: string,
    expectedVersion: number,
    set: Partial<NewChronicleEntry> & { updatedBy: string },
  ): Promise<ChronicleEntryRow | null> {
    const [row] = await db
      .update(chronicleEntries)
      .set({ ...set, version: sql`${chronicleEntries.version} + 1`, updatedAt: new Date() })
      .where(
        and(
          eq(chronicleEntries.id, entryId),
          eq(chronicleEntries.version, expectedVersion),
          isNull(chronicleEntries.deletedAt),
        ),
      )
      .returning();

    return row ?? null;
  }

  /** Deletes an entry for good (soft, so a recorded event is never recorded again). */
  async delete(db: AppDatabase, entryId: string, expectedVersion: number, actorId: string): Promise<ChronicleEntryRow | null> {
    return this.update(db, entryId, expectedVersion, { deletedAt: new Date(), updatedBy: actorId });
  }
}
