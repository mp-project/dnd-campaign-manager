import { notifyAccountActivity } from "#core/events/adminChanges";
import { and, asc, desc, eq, inArray, isNull, max, notInArray, type SQL, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { campaigns } from "#core/db/schema";
import { assets, type AssetRow, translatedContent } from "#src/modules/assets/index";
import {
  type SessionReminderKind,
  sessionReminders,
  type SessionResponse,
  type SessionResponseRow,
  sessionResponses,
  type SessionRow,
  sessions,
} from "#src/modules/sessions/domain/entities/SessionsTable";

export type { SessionResponseRow, SessionRow };

/** A session with its asset, which holds name, summary and status. */
export type SessionWithAsset = { session: SessionRow; asset: AssetRow };

/**
 * Session rows only change through the history; reads join the asset they belong to. Answers are
 * written here directly (they have no history).
 */
export class SessionsRepository {
  async findById(db: AppDatabase, sessionId: string): Promise<SessionWithAsset | null> {
    const [row] = await this.selectWithAsset(db).where(and(eq(sessions.id, sessionId), isNull(sessions.deletedAt)));

    return row ?? null;
  }

  async findByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, SessionWithAsset>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await this.selectWithAsset(db).where(
      and(inArray(sessions.assetId, [...assetIds]), isNull(sessions.deletedAt)),
    );

    return new Map(rows.map((row) => [row.asset.id, row]));
  }

  /** The sessions of a campaign `where` (a condition on their asset) lets through, newest start first. */
  async list(
    db: AppDatabase,
    filter: { campaignId: string; where: SQL; assetIds?: readonly string[] | undefined },
  ): Promise<SessionWithAsset[]> {
    if (filter.assetIds?.length === 0) {
      return [];
    }

    return this.selectWithAsset(db)
      .where(
        and(
          eq(sessions.campaignId, filter.campaignId),
          isNull(sessions.deletedAt),
          filter.where,
          filter.assetIds ? inArray(sessions.assetId, [...filter.assetIds]) : undefined,
        ),
      )
      .orderBy(desc(sessions.startsAt), desc(sessions.number));
  }

  /** Session ids by asset id; assets without an active session are missing. */
  async findIdsByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await db
      .select({ id: sessions.id, assetId: sessions.assetId })
      .from(sessions)
      .where(and(inArray(sessions.assetId, [...assetIds]), isNull(sessions.deletedAt)));

    return new Map(rows.map((row) => [row.assetId, row.id]));
  }

  /** The next free number of the campaign; call under the campaign's numbering lock. */
  async nextNumber(db: AppDatabase, campaignId: string): Promise<number> {
    const [row] = await db
      .select({ highest: max(sessions.number) })
      .from(sessions)
      .where(eq(sessions.campaignId, campaignId));

    return (row?.highest ?? 0) + 1;
  }

  /**
   * Assets of the sessions an account reads, for the visibility provider: those it was invited to
   * (the invitation went out, so a draft called off or closed without one stays hidden), running ones
   * it takes part in and played ones it attended. A select of `id`, run by the content access together with the others.
   */
  invitedAssetIdsQuery(campaignId: string, userId: string): SQL {
    return sql`select ${sessions.assetId} as id from ${sessions}
      where ${sessions.campaignId} = ${campaignId} and ${sessions.deletedAt} is null
        and (((${sessions.invitedAt} is not null or ${sessions.state} = 'RUNNING') and ${sessions.participantIds} @> array[${userId}]::uuid[])
          or (${sessions.state} = 'PLAYED' and ${sessions.attendeeIds} @> array[${userId}]::uuid[]))`;
  }

  /**
   * The session a moment belongs to: the one running at the game table then, else by plan: not called
   * off, from an hour before its start until two hours after its end (four hours after the start
   * without an end); the one starting nearest if several.
   */
  async findAt(db: AppDatabase, campaignId: string, at: Date): Promise<SessionRow | null> {
    const ranThen = sql`(${sessions.startedAt} is not null and ${sessions.startedAt} <= ${at} and coalesce(${sessions.playedAt}, 'infinity') >= ${at})`;
    const [row] = await db
      .select()
      .from(sessions)
      .where(
        and(
          eq(sessions.campaignId, campaignId),
          isNull(sessions.deletedAt),
          sql`${sessions.state} <> 'CANCELLED'`,
          sql`(${ranThen} or (${sessions.startedAt} is null and ${sessions.startsAt} - interval '1 hour' <= ${at}
            and coalesce(${sessions.endsAt}, ${sessions.startsAt} + interval '4 hours') + interval '2 hours' >= ${at}))`,
        ),
      )
      .orderBy(sql`${ranThen} desc`, sql`abs(extract(epoch from ${sessions.startsAt} - ${at}::timestamptz))`)
      .limit(1);

    return row ?? null;
  }

  /** The campaign's session running at the game table; at most one. */
  async findRunning(db: AppDatabase, campaignId: string): Promise<SessionWithAsset | null> {
    const [row] = await this.selectWithAsset(db).where(
      and(eq(sessions.campaignId, campaignId), eq(sessions.state, "RUNNING"), isNull(sessions.deletedAt)),
    );

    return row ?? null;
  }

  /** Locks the session row for a change, so what it is compared with is the state it changes. */
  async lockForUpdate(db: AppDatabase, sessionId: string): Promise<SessionRow | null> {
    const [row] = await db
      .select()
      .from(sessions)
      .where(and(eq(sessions.id, sessionId), isNull(sessions.deletedAt)))
      .for("update");

    return row ?? null;
  }

  async listResponses(db: AppDatabase, sessionIds: readonly string[]): Promise<SessionResponseRow[]> {
    if (sessionIds.length === 0) {
      return [];
    }

    return db
      .select()
      .from(sessionResponses)
      .where(inArray(sessionResponses.sessionId, [...sessionIds]))
      .orderBy(asc(sessionResponses.respondedAt));
  }

  async upsertResponse(
    db: AppDatabase,
    input: { sessionId: string; campaignId: string; userId: string; response: SessionResponse; respondedAt: Date },
  ): Promise<SessionResponseRow> {
    const [row] = await db
      .insert(sessionResponses)
      .values(input)
      .onConflictDoUpdate({
        target: [sessionResponses.sessionId, sessionResponses.userId],
        set: { response: input.response, respondedAt: input.respondedAt },
      })
      .returning();
    await notifyAccountActivity(db, [input.userId]);

    return row as SessionResponseRow;
  }

  /** Forgets the answers of the session: all of them, or those of accounts no longer invited. */
  async deleteResponses(db: AppDatabase, sessionId: string, keepUserIds?: readonly string[]): Promise<void> {
    await db
      .delete(sessionResponses)
      .where(
        and(
          eq(sessionResponses.sessionId, sessionId),
          keepUserIds && keepUserIds.length > 0 ? notInArray(sessionResponses.userId, [...keepUserIds]) : undefined,
        ),
      );
  }

  /** Locks the session row for the answer of a participant, so it waits for a running change. */
  async lockForShare(db: AppDatabase, sessionId: string): Promise<SessionRow | null> {
    const [row] = await db
      .select()
      .from(sessions)
      .where(and(eq(sessions.id, sessionId), isNull(sessions.deletedAt)))
      .for("share");

    return row ?? null;
  }

  /**
   * Invited sessions whose automatic reminder of `kind` is due at `now` and hasn't gone out for the
   * time it reminds of: a day before the start (`START`) or before the answer date (`ANSWER`), not
   * past it, of active content in a campaign that isn't archived, invited at least an hour ago (the
   * invitation itself was the news then).
   */
  async listDueReminders(
    db: AppDatabase,
    kind: SessionReminderKind,
    now: Date,
    input: { leadMs: number; invitedBeforeMs: number; limit: number; sessionId?: string },
  ): Promise<Array<{ sessionId: string; campaignId: string; dueFor: Date }>> {
    const dueFor = kind === "START" ? sessions.startsAt : sessions.replyBy;
    const until = new Date(now.getTime() + input.leadMs);
    const invitedBefore = new Date(now.getTime() - input.invitedBeforeMs);
    const rows = await db
      .select({ sessionId: sessions.id, campaignId: sessions.campaignId, dueFor })
      .from(sessions)
      .innerJoin(assets, and(eq(assets.id, sessions.assetId), isNull(assets.deletedAt)))
      .innerJoin(campaigns, eq(campaigns.id, sessions.campaignId))
      .where(
        and(
          input.sessionId ? eq(sessions.id, input.sessionId) : undefined,
          isNull(sessions.deletedAt),
          eq(sessions.state, "INVITED"),
          eq(assets.status, "ACTIVE"),
          isNull(campaigns.archivedAt),
          isNull(campaigns.deletedAt),
          sql`${sessions.invitedAt} < ${invitedBefore}`,
          sql`${sessions.startsAt} > ${now}`,
          sql`${dueFor} > ${now} and ${dueFor} <= ${until}`,
          sql`not exists (select 1 from ${sessionReminders} where ${sessionReminders.sessionId} = ${sessions.id}
            and ${sessionReminders.kind} = ${kind} and ${sessionReminders.dueFor} = ${dueFor})`,
        ),
      )
      .orderBy(asc(dueFor))
      .limit(input.limit);

    return rows.filter((row): row is { sessionId: string; campaignId: string; dueFor: Date } => row.dueFor !== null);
  }

  /** Claims an automatic reminder; false when another run claimed it already. */
  async createReminder(
    db: AppDatabase,
    row: { sessionId: string; campaignId: string; kind: SessionReminderKind; dueFor: Date; sentAt: Date },
  ): Promise<boolean> {
    const inserted = await db
      .insert(sessionReminders)
      .values(row)
      .onConflictDoNothing()
      .returning({ sessionId: sessionReminders.sessionId });

    return inserted.length > 0;
  }

  private selectWithAsset(db: AppDatabase) {
    return translatedContent(
      db,
      db
        .select({ session: sessions, asset: assets })
        .from(sessions)
        .innerJoin(assets, and(eq(assets.id, sessions.assetId), isNull(assets.deletedAt))),
    );
  }
}
