import { and, desc, eq, getTableColumns, inArray, isNull, lte, sql } from "drizzle-orm";

import { lockForKey } from "#core/db/advisoryLock";
import type { AppDatabase } from "#core/db/pool";
import {
  reputationAccounts,
  reputationEntries,
} from "#src/modules/reputation/domain/entities/ReputationTable";

export type ReputationAccountRow = typeof reputationAccounts.$inferSelect;
export type ReputationEntryRow = typeof reputationEntries.$inferSelect;

/** How many of an account's newest entries its trend shows. */
const REPUTATION_TREND_LENGTH = 12;

/** Most entries an account's detail answers with. */
const ACCOUNT_ENTRIES_LIMIT = 500;

export class ReputationRepository {
  async findAccount(db: AppDatabase, accountId: string): Promise<ReputationAccountRow | null> {
    const [row] = await db
      .select()
      .from(reputationAccounts)
      .where(and(eq(reputationAccounts.id, accountId), isNull(reputationAccounts.deletedAt)));

    return row ?? null;
  }

  async findAccountBySubject(db: AppDatabase, subjectAssetId: string): Promise<ReputationAccountRow | null> {
    const [row] = await db
      .select()
      .from(reputationAccounts)
      .where(and(eq(reputationAccounts.subjectAssetId, subjectAssetId), isNull(reputationAccounts.deletedAt)));

    return row ?? null;
  }

  /**
   * Locks the account until the transaction ends, so its entries are written one after the other.
   * The campaign's bookings are locked first: one action books on several accounts (shares, a
   * quest's subjects) in its own order, so two of them could otherwise wait for each other.
   */
  async lockAccount(db: AppDatabase, account: { id: string; campaignId: string }): Promise<void> {
    await lockForKey(db, `reputation.bookings:${account.campaignId}`);
    await db.select({ id: reputationAccounts.id }).from(reputationAccounts).where(eq(reputationAccounts.id, account.id)).for("update");
  }

  async listAccounts(
    db: AppDatabase,
    filter: { campaignId: string; subjectAssetId?: string | undefined },
  ): Promise<ReputationAccountRow[]> {
    return db
      .select()
      .from(reputationAccounts)
      .where(
        and(
          eq(reputationAccounts.campaignId, filter.campaignId),
          isNull(reputationAccounts.deletedAt),
          filter.subjectAssetId ? eq(reputationAccounts.subjectAssetId, filter.subjectAssetId) : undefined,
        ),
      );
  }

  /** Per account its number of entries and the newest ones (newest first) for points and trend. */
  async listNewestEntries(
    db: AppDatabase,
    accountIds: readonly string[],
  ): Promise<Map<string, { entryCount: number; newest: ReputationEntryRow[] }>> {
    const result = new Map(accountIds.map((id) => [id, { entryCount: 0, newest: [] as ReputationEntryRow[] }]));

    if (accountIds.length === 0) return result;

    const ranked = db
      .select({
        ...getTableColumns(reputationEntries),
        rank: sql<number>`row_number() over (partition by ${reputationEntries.accountId} order by ${reputationEntries.sequence} desc)`.as("rank"),
        total: sql<number>`count(*) over (partition by ${reputationEntries.accountId})`.as("total"),
      })
      .from(reputationEntries)
      .where(inArray(reputationEntries.accountId, [...accountIds]))
      .as("ranked");

    const rows = await db.select().from(ranked).where(lte(ranked.rank, REPUTATION_TREND_LENGTH)).orderBy(ranked.rank);

    for (const row of rows) {
      const { rank, total, ...entry } = row;
      const summary = result.get(entry.accountId);
      if (!summary || rank > REPUTATION_TREND_LENGTH) continue;
      summary.entryCount = Number(total);
      summary.newest.push(entry);
    }

    return result;
  }

  async listEntries(db: AppDatabase, accountId: string): Promise<ReputationEntryRow[]> {
    return db
      .select()
      .from(reputationEntries)
      .where(eq(reputationEntries.accountId, accountId))
      .orderBy(desc(reputationEntries.sequence))
      .limit(ACCOUNT_ENTRIES_LIMIT);
  }

  /** The newest entries of the campaign's accounts. */
  async listRecentEntries(db: AppDatabase, campaignId: string, limit: number): Promise<ReputationEntryRow[]> {
    return db
      .select(getTableColumns(reputationEntries))
      .from(reputationEntries)
      .innerJoin(reputationAccounts, eq(reputationAccounts.id, reputationEntries.accountId))
      .where(and(eq(reputationEntries.campaignId, campaignId), isNull(reputationAccounts.deletedAt)))
      .orderBy(desc(reputationEntries.sequence))
      .limit(limit);
  }

  async findNewestEntry(db: AppDatabase, accountId: string): Promise<ReputationEntryRow | null> {
    const [row] = await db
      .select()
      .from(reputationEntries)
      .where(eq(reputationEntries.accountId, accountId))
      .orderBy(desc(reputationEntries.sequence))
      .limit(1);

    return row ?? null;
  }

  async findEntry(db: AppDatabase, entryId: string): Promise<ReputationEntryRow | null> {
    const [row] = await db.select().from(reputationEntries).where(eq(reputationEntries.id, entryId));

    return row ?? null;
  }

  async findEntries(db: AppDatabase, entryIds: readonly string[]): Promise<Map<string, ReputationEntryRow>> {
    if (entryIds.length === 0) return new Map();

    const rows = await db.select().from(reputationEntries).where(inArray(reputationEntries.id, [...entryIds]));

    return new Map(rows.map((row) => [row.id, row]));
  }

  /** The shares a change passed on to the places above, oldest first. */
  async listShares(db: AppDatabase, entryId: string): Promise<ReputationEntryRow[]> {
    return db
      .select()
      .from(reputationEntries)
      .where(and(eq(reputationEntries.causedByEntryId, entryId), isNull(reputationEntries.deletedAt)))
      .orderBy(reputationEntries.sequence);
  }

  /** The entries content booked for one source key (`QUEST`), oldest first. */
  async listBySource(db: AppDatabase, sourceAssetId: string, sourceKey: string): Promise<ReputationEntryRow[]> {
    return db
      .select()
      .from(reputationEntries)
      .where(
        and(
          eq(reputationEntries.sourceAssetId, sourceAssetId),
          eq(reputationEntries.sourceKey, sourceKey),
          isNull(reputationEntries.deletedAt),
        ),
      )
      .orderBy(reputationEntries.sequence);
  }

  /** For each of the entries that was taken back: the entry that did it. */
  async findReversals(db: AppDatabase, entryIds: readonly string[]): Promise<Map<string, string>> {
    if (entryIds.length === 0) return new Map();

    const rows = await db
      .select({ id: reputationEntries.id, reversesEntryId: reputationEntries.reversesEntryId })
      .from(reputationEntries)
      .where(and(inArray(reputationEntries.reversesEntryId, [...entryIds]), isNull(reputationEntries.deletedAt)));

    return new Map(rows.flatMap(({ id, reversesEntryId }) => (reversesEntryId ? [[reversesEntryId, id] as const] : [])));
  }
}
