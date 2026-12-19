import { ValidationError } from "#core/error/http/index";
import { and, count, desc, eq, inArray, isNotNull, isNull, lt, or, type SQL } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { decodeStringCursor } from "#core/http/listResponse";
import {
  notifications,
  type NotificationKind,
  type NotificationRow,
} from "#src/modules/notifications/domain/entities/NotificationsTable";

export type CreateNotificationInput = {
  userId: string;
  campaignId: string | null;
  kind: NotificationKind;
  messageKey: string;
  params: Record<string, string | number | boolean | null>;
  subjectId: string | null;
  sourceEventId: string;
};

export class NotificationsRepository {
  /** Null when the account got a letter from this event already. */
  async create(db: AppDatabase, input: CreateNotificationInput): Promise<NotificationRow | null> {
    const [row] = await db.insert(notifications).values(input).onConflictDoNothing().returning();

    return row ?? null;
  }

  /** Accounts holding letters about a campaign (they go when the campaign is deleted). */
  async listRecipientsOfCampaign(db: AppDatabase, campaignId: string): Promise<string[]> {
    const rows = await db
      .selectDistinct({ userId: notifications.userId })
      .from(notifications)
      .where(eq(notifications.campaignId, campaignId));

    return rows.map((row) => row.userId);
  }

  /** Marks the letter announced; null when it was already (or is gone). */
  async claimAnnouncement(db: AppDatabase, notificationId: string): Promise<NotificationRow | null> {
    const [row] = await db
      .update(notifications)
      .set({ announcedAt: new Date() })
      .where(and(eq(notifications.id, notificationId), isNull(notifications.announcedAt)))
      .returning();

    return row ?? null;
  }

  /** Newest first; one more than `limit`, so the caller knows whether there is a next page. */
  async listForUser(
    db: AppDatabase,
    filter: { userId: string; archived: boolean; limit: number; cursor?: string | undefined },
  ): Promise<NotificationRow[]> {
    return db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, filter.userId),
          filter.archived ? isNotNull(notifications.archivedAt) : isNull(notifications.archivedAt),
          this.cursorWhere(filter.cursor),
        ),
      )
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(filter.limit + 1);
  }

  async countUnread(db: AppDatabase, userId: string): Promise<number> {
    const [row] = await db
      .select({ value: count() })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, userId),
          isNull(notifications.readAt),
          isNull(notifications.archivedAt),
        ),
      );

    return row?.value ?? 0;
  }

  async findForUser(
    db: AppDatabase,
    userId: string,
    notificationId: string,
  ): Promise<NotificationRow | null> {
    const [row] = await db
      .select()
      .from(notifications)
      .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)));

    return row ?? null;
  }

  /** Changes only the own letter; null when there is none. */
  async update(
    db: AppDatabase,
    userId: string,
    notificationId: string,
    changes: Partial<Pick<NotificationRow, "readAt" | "archivedAt">>,
  ): Promise<NotificationRow | null> {
    const [row] = await db
      .update(notifications)
      .set(changes)
      .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
      .returning();

    return row ?? null;
  }

  /** Marks every unread current letter of the account read; returns them. */
  async updateAllRead(db: AppDatabase, userId: string, readAt: Date): Promise<NotificationRow[]> {
    return db
      .update(notifications)
      .set({ readAt })
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt), isNull(notifications.archivedAt)))
      .returning();
  }

  async delete(db: AppDatabase, userId: string, notificationId: string): Promise<boolean> {
    const deleted = await db
      .delete(notifications)
      .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
      .returning({ id: notifications.id });

    return deleted.length > 0;
  }

  /** Deletes every letter of a kind about these subjects; returns what went. */
  async deleteAbout(db: AppDatabase, kind: NotificationRow["kind"], subjectIds: readonly string[]): Promise<NotificationRow[]> {
    if (subjectIds.length === 0) {
      return [];
    }

    return db
      .delete(notifications)
      .where(and(eq(notifications.kind, kind), inArray(notifications.subjectId, [...subjectIds])))
      .returning();
  }

  /** Deletes the letter of this kind while it is unread; null otherwise. */
  async deleteUnread(db: AppDatabase, kind: NotificationRow["kind"], notificationId: string): Promise<NotificationRow | null> {
    const [row] = await db
      .delete(notifications)
      .where(and(eq(notifications.id, notificationId), eq(notifications.kind, kind), isNull(notifications.readAt)))
      .returning();

    return row ?? null;
  }

  private cursorWhere(cursor: string | undefined): SQL | undefined {
    if (!cursor) {
      return undefined;
    }

    const { value, id } = decodeStringCursor(cursor);
    const createdAt = new Date(value);

    if (Number.isNaN(createdAt.getTime())) {
      throw new ValidationError("Invalid pagination cursor");
    }

    return or(
      lt(notifications.createdAt, createdAt),
      and(eq(notifications.createdAt, createdAt), lt(notifications.id, id)),
    );
  }
}
