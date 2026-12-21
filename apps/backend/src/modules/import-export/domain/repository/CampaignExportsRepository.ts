import { notifyAccountActivity } from "#core/events/adminChanges";
import { and, desc, eq, gt, inArray, isNull, lt, ne, or } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import {
  type CampaignExportRow,
  campaignExports,
} from "#src/modules/import-export/domain/entities/CampaignExportsTable";

type NewCampaignExport = typeof campaignExports.$inferInsert;
type CampaignExportChange = Partial<Omit<NewCampaignExport, "id" | "campaignId">>;

/** The newest exports a campaign shows; older ones are gone within a week anyway. */
const LIST_LIMIT = 20;

export class CampaignExportsRepository {
  async create(db: AppDatabase, values: NewCampaignExport): Promise<CampaignExportRow> {
    const [row] = await db.insert(campaignExports).values(values).returning();
    await notifyAccountActivity(db, [values.requestedBy]);

    if (!row) throw new Error("Insert of a campaign export returned no row");
    return row;
  }

  async update(db: AppDatabase, id: string, change: CampaignExportChange): Promise<CampaignExportRow | null> {
    const [row] = await db.update(campaignExports).set(change).where(eq(campaignExports.id, id)).returning();

    return row ?? null;
  }

  async findById(db: AppDatabase, campaignId: string, id: string): Promise<CampaignExportRow | null> {
    const [row] = await db
      .select()
      .from(campaignExports)
      .where(and(eq(campaignExports.campaignId, campaignId), eq(campaignExports.id, id)));

    return row ?? null;
  }

  /** Locks the row for the worker building it; null when it is gone (campaign deleted). */
  async findForBuild(db: AppDatabase, id: string): Promise<CampaignExportRow | null> {
    const [row] = await db.select().from(campaignExports).where(eq(campaignExports.id, id)).for("update");

    return row ?? null;
  }

  /** Exports still under way or downloadable at `now`, newest first. */
  async list(db: AppDatabase, campaignId: string, now: Date): Promise<CampaignExportRow[]> {
    return db
      .select()
      .from(campaignExports)
      .where(
        and(
          eq(campaignExports.campaignId, campaignId),
          or(ne(campaignExports.status, "READY"), gt(campaignExports.expiresAt, now)),
        ),
      )
      .orderBy(desc(campaignExports.createdAt), desc(campaignExports.id))
      .limit(LIST_LIMIT);
  }

  /** An export of the campaign the worker hasn't finished; locked, so two requests wait for each other. */
  async findUnfinished(db: AppDatabase, campaignId: string): Promise<CampaignExportRow | null> {
    const [row] = await db
      .select()
      .from(campaignExports)
      .where(and(eq(campaignExports.campaignId, campaignId), inArray(campaignExports.status, ["PENDING", "RUNNING"])))
      .limit(1)
      .for("update");

    return row ?? null;
  }

  /**
   * What the cleanup removes: files past their week, failed exports older than a week, and exports
   * the worker never finished (`staleBefore`), which become failed first.
   */
  async listDue(
    db: AppDatabase,
    input: { now: Date; failedBefore: Date; staleBefore: Date },
  ): Promise<{ expired: CampaignExportRow[]; stale: CampaignExportRow[] }> {
    const expired = await db
      .select()
      .from(campaignExports)
      .where(
        or(
          and(eq(campaignExports.status, "READY"), lt(campaignExports.expiresAt, input.now)),
          and(eq(campaignExports.status, "FAILED"), lt(campaignExports.createdAt, input.failedBefore)),
        ),
      );
    const stale = await db
      .select()
      .from(campaignExports)
      .where(
        and(
          inArray(campaignExports.status, ["PENDING", "RUNNING"]),
          lt(campaignExports.createdAt, input.staleBefore),
          isNull(campaignExports.finishedAt),
        ),
      );

    return { expired, stale };
  }

  async delete(db: AppDatabase, ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    await db.delete(campaignExports).where(inArray(campaignExports.id, [...ids]));
  }
}
