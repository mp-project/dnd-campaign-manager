import { and, eq, gt, inArray, isNull, lte, or } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import {
  type SubscriptionRow,
  subscriptions,
} from "#src/modules/subscriptions/domain/entities/SubscriptionsTable";

export class SubscriptionsRepository {
  /** The account's plan while it runs; null when it has none or it has expired. */
  async findActiveByUser(db: AppDatabase, userId: string, now: Date): Promise<SubscriptionRow | null> {
    const [row] = await db
      .select()
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.userId, userId),
          or(isNull(subscriptions.expiresAt), gt(subscriptions.expiresAt, now)),
        ),
      )
      .limit(1);

    return row ?? null;
  }

  async findByUser(db: AppDatabase, userId: string): Promise<SubscriptionRow | null> {
    const [row] = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1);

    return row ?? null;
  }

  async updateOrCreate(
    db: AppDatabase,
    values: Pick<SubscriptionRow, "userId" | "plan" | "source" | "expiresAt">,
  ): Promise<void> {
    const now = new Date();

    await db
      .insert(subscriptions)
      .values({ ...values, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({
        target: subscriptions.userId,
        set: {
          plan: values.plan,
          source: values.source,
          expiresAt: values.expiresAt,
          expiryAnnouncedAt: null,
          updatedAt: now,
        },
      });
  }

  /**
   * Plans that ran out and were not announced yet, marked as announced in the same statement, so
   * two workers never announce one twice.
   */
  async claimExpired(db: AppDatabase, now: Date, limit: number): Promise<SubscriptionRow[]> {
    const due = db
      .select({ userId: subscriptions.userId })
      .from(subscriptions)
      .where(and(lte(subscriptions.expiresAt, now), isNull(subscriptions.expiryAnnouncedAt)))
      .limit(limit)
      .for("update", { skipLocked: true });

    return db
      .update(subscriptions)
      .set({ expiryAnnouncedAt: now })
      .where(inArray(subscriptions.userId, due))
      .returning();
  }

  async delete(db: AppDatabase, userId: string): Promise<void> {
    await db.delete(subscriptions).where(eq(subscriptions.userId, userId));
  }
}
