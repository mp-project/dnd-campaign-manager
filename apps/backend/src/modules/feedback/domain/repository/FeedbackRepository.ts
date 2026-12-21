import { and, eq, inArray, isNotNull, isNull, lt, or } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { feedbackReports } from "#src/modules/feedback/domain/entities/FeedbackReportsTable";

export type FeedbackReportRow = typeof feedbackReports.$inferSelect;

export class FeedbackRepository {
  async create(db: AppDatabase, values: typeof feedbackReports.$inferInsert): Promise<FeedbackReportRow> {
    const [row] = await db.insert(feedbackReports).values(values).returning();

    return row as FeedbackReportRow;
  }

  async findById(db: AppDatabase, id: string): Promise<FeedbackReportRow | null> {
    const [row] = await db.select().from(feedbackReports).where(eq(feedbackReports.id, id));

    return row ?? null;
  }

  /** Sets the screenshot unless the report already has one; whether it did. */
  async updateScreenshot(db: AppDatabase, id: string, screenshotKey: string): Promise<boolean> {
    const rows = await db
      .update(feedbackReports)
      .set({ screenshotKey })
      .where(and(eq(feedbackReports.id, id), isNull(feedbackReports.screenshotKey)))
      .returning({ id: feedbackReports.id });

    return rows.length > 0;
  }

  async listWithAttachmentsBefore(db: AppDatabase, before: Date, limit: number): Promise<{ id: string; screenshotKey: string | null }[]> {
    return db
      .select({ id: feedbackReports.id, screenshotKey: feedbackReports.screenshotKey })
      .from(feedbackReports)
      .where(
        and(lt(feedbackReports.createdAt, before), or(isNotNull(feedbackReports.log), isNotNull(feedbackReports.screenshotKey))),
      )
      .orderBy(feedbackReports.createdAt)
      .limit(limit);
  }

  async updateAttachmentsRemoved(db: AppDatabase, ids: readonly string[]): Promise<void> {
    await db.update(feedbackReports).set({ log: null, screenshotKey: null }).where(inArray(feedbackReports.id, [...ids]));
  }

  async deleteBefore(db: AppDatabase, before: Date): Promise<void> {
    await db
      .delete(feedbackReports)
      .where(and(lt(feedbackReports.createdAt, before), isNull(feedbackReports.screenshotKey)));
  }

  async isScreenshotKeyInUse(db: AppDatabase, key: string): Promise<boolean> {
    const rows = await db
      .select({ id: feedbackReports.id })
      .from(feedbackReports)
      .where(eq(feedbackReports.screenshotKey, key))
      .limit(1);

    return rows.length > 0;
  }
}
