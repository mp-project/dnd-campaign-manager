import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import {
  assetOrigins,
  type AssetOriginRow,
  type ContentInstallRow,
  contentInstalls,
  type OfficialReleaseRow,
  officialReleases,
} from "#src/modules/import-export/domain/entities/CampaignImportsTable";

type NewOfficialRelease = typeof officialReleases.$inferInsert;

/** Copies noted per statement. */
const SYNC_BATCH = 500;

/** Official releases, the packages campaigns took over, and which copies belong to them. */
export class ContentUpdatesRepository {
  // Official releases

  async createRelease(db: AppDatabase, values: NewOfficialRelease): Promise<OfficialReleaseRow> {
    const [row] = await db.insert(officialReleases).values(values).returning();

    if (!row) throw new Error("Insert of an official release returned no row");
    return row;
  }

  async updateRelease(db: AppDatabase, id: string, change: Partial<Omit<NewOfficialRelease, "id">>): Promise<OfficialReleaseRow | null> {
    const [row] = await db.update(officialReleases).set(change).where(eq(officialReleases.id, id)).returning();

    return row ?? null;
  }

  async findRelease(db: AppDatabase, id: string): Promise<OfficialReleaseRow | null> {
    const [row] = await db.select().from(officialReleases).where(eq(officialReleases.id, id));

    return row ?? null;
  }

  async findReleaseByLabel(db: AppDatabase, rulesetId: string, label: string): Promise<OfficialReleaseRow | null> {
    const [row] = await db
      .select()
      .from(officialReleases)
      .where(and(eq(officialReleases.rulesetId, rulesetId), eq(officialReleases.label, label)));

    return row ?? null;
  }

  /** The newest ready release of each ruleset. */
  async findLatestReady(db: AppDatabase, rulesetIds: readonly string[]): Promise<Map<string, OfficialReleaseRow>> {
    if (rulesetIds.length === 0) return new Map();
    const rows = await db
      .selectDistinctOn([officialReleases.rulesetId])
      .from(officialReleases)
      .where(and(inArray(officialReleases.rulesetId, [...new Set(rulesetIds)]), eq(officialReleases.status, "READY"), isNotNull(officialReleases.readyAt)))
      .orderBy(officialReleases.rulesetId, desc(officialReleases.readyAt));

    return new Map(rows.map((row) => [row.rulesetId, row]));
  }

  async listReleases(db: AppDatabase, rulesetId: string | null): Promise<OfficialReleaseRow[]> {
    return db
      .select()
      .from(officialReleases)
      .where(rulesetId ? eq(officialReleases.rulesetId, rulesetId) : undefined)
      .orderBy(desc(officialReleases.createdAt));
  }

  // Installs

  /** Creates the campaign's install of a source or moves it to the version. */
  async upsertInstall(
    db: AppDatabase,
    values: { campaignId: string; sourceKind: ContentInstallRow["sourceKind"]; sourceId: string; versionId: string | null; at: Date },
  ): Promise<ContentInstallRow> {
    const [row] = await db
      .insert(contentInstalls)
      .values({ ...values, installedAt: values.at, updatedAt: values.at })
      .onConflictDoUpdate({
        target: [contentInstalls.campaignId, contentInstalls.sourceKind, contentInstalls.sourceId],
        set: { versionId: values.versionId, updatedAt: values.at },
      })
      .returning();

    if (!row) throw new Error("Upsert of a content install returned no row");
    return row;
  }

  async updateInstall(db: AppDatabase, id: string, change: { versionId: string | null; updatedAt: Date }): Promise<void> {
    await db.update(contentInstalls).set(change).where(eq(contentInstalls.id, id));
  }

  async findInstall(db: AppDatabase, campaignId: string, id: string): Promise<ContentInstallRow | null> {
    const [row] = await db
      .select()
      .from(contentInstalls)
      .where(and(eq(contentInstalls.id, id), eq(contentInstalls.campaignId, campaignId)));

    return row ?? null;
  }

  async listInstalls(db: AppDatabase, campaignId: string): Promise<ContentInstallRow[]> {
    return db.select().from(contentInstalls).where(eq(contentInstalls.campaignId, campaignId)).orderBy(contentInstalls.installedAt);
  }

  async listInstallsOfSource(db: AppDatabase, sourceKind: ContentInstallRow["sourceKind"], sourceId: string): Promise<ContentInstallRow[]> {
    return db
      .select()
      .from(contentInstalls)
      .where(and(eq(contentInstalls.sourceKind, sourceKind), eq(contentInstalls.sourceId, sourceId)));
  }

  async listPackageInstallsAmong(
    db: AppDatabase,
    campaignIds: readonly string[],
    packageIds: readonly string[],
  ): Promise<Array<{ campaignId: string; packageId: string }>> {
    if (campaignIds.length === 0 || packageIds.length === 0) return [];
    return db
      .select({ campaignId: contentInstalls.campaignId, packageId: contentInstalls.sourceId })
      .from(contentInstalls)
      .where(
        and(
          eq(contentInstalls.sourceKind, "PACKAGE"),
          inArray(contentInstalls.campaignId, [...campaignIds]),
          inArray(contentInstalls.sourceId, [...packageIds]),
        ),
      );
  }

  async deleteInstallsOfCampaign(db: AppDatabase, campaignId: string): Promise<void> {
    await db.delete(contentInstalls).where(eq(contentInstalls.campaignId, campaignId));
  }

  // Copies

  /**
   * Hands the campaign's copies to an install: those named, or (`assetIds` null) every copy of the
   * campaign that belongs to none yet. Answers the asset ids handed over.
   */
  async attachCopies(db: AppDatabase, campaignId: string, installId: string, assetIds: readonly string[] | null): Promise<string[]> {
    if (assetIds && assetIds.length === 0) return [];
    const rows = await db
      .update(assetOrigins)
      .set({ installId })
      .where(
        and(
          eq(assetOrigins.campaignId, campaignId),
          assetIds ? inArray(assetOrigins.assetId, [...assetIds]) : isNull(assetOrigins.installId),
        ),
      )
      .returning({ assetId: assetOrigins.assetId });

    return rows.map((row) => row.assetId);
  }

  /** Notes how far each copy's history went when its package wrote it last. */
  async markSynced(db: AppDatabase, sequences: ReadonlyMap<string, number>): Promise<void> {
    const entries = [...sequences];

    for (let start = 0; start < entries.length; start += SYNC_BATCH) {
      const values = sql.join(
        entries.slice(start, start + SYNC_BATCH).map(([assetId, seq]) => sql`(${assetId}::uuid, ${seq}::bigint)`),
        sql`, `,
      );

      await db.execute(
        sql`update ${assetOrigins} set synced_seq = synced.seq from (values ${values}) as synced(asset_id, seq) where ${assetOrigins.assetId} = synced.asset_id`,
      );
    }
  }

  async findCopies(db: AppDatabase, assetIds: readonly string[]): Promise<AssetOriginRow[]> {
    if (assetIds.length === 0) return [];
    return db.select().from(assetOrigins).where(inArray(assetOrigins.assetId, [...new Set(assetIds)]));
  }

  async findInstalls(db: AppDatabase, ids: readonly string[]): Promise<ContentInstallRow[]> {
    if (ids.length === 0) return [];
    return db.select().from(contentInstalls).where(inArray(contentInstalls.id, [...new Set(ids)]));
  }
}
