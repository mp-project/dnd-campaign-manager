import { notifyAccountActivity } from "#core/events/adminChanges";
import { and, desc, eq, inArray, isNull, lt, ne, notExists, notInArray, or, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { assets } from "#src/modules/assets/domain/entities/AssetsTable";
import {
  assetOrigins,
  CAMPAIGN_IMPORT_TYPE,
  contentInstalls,
  OFFICIAL_IMPORT_TYPE,
  type CampaignImportRow,
  campaignImports,
} from "#src/modules/import-export/domain/entities/CampaignImportsTable";

type NewCampaignImport = typeof campaignImports.$inferInsert;
type CampaignImportChange = Partial<Omit<NewCampaignImport, "id">>;

/** The newest imports a campaign shows; finished ones are gone within a week anyway. */
const LIST_LIMIT = 10;

/** States in which an import holds the campaign: one at a time. */
const OPEN_STATUSES = ["UPLOADING", "CHECKING", "CHECKED", "APPLYING"] as const;

export class CampaignImportsRepository {
  /**
   * A campaign's own content of these types, not archived: copies of official content (those
   * belonging to an official install) left out.
   */
  async listOwnContentOfTypes(db: AppDatabase, campaignId: string, assetTypes: readonly string[]): Promise<string[]> {
    const officialCopy = db
      .select({ one: sql`1` })
      .from(assetOrigins)
      .innerJoin(contentInstalls, eq(contentInstalls.id, assetOrigins.installId))
      .where(and(eq(assetOrigins.assetId, assets.id), eq(contentInstalls.sourceKind, "OFFICIAL")));
    const rows = await db
      .select({ id: assets.id })
      .from(assets)
      .where(
        and(
          eq(assets.campaignId, campaignId),
          isNull(assets.deletedAt),
          ne(assets.status, "ARCHIVED"),
          inArray(assets.assetType, assetTypes as (typeof assets.assetType.enumValues)[number][]),
          notExists(officialCopy),
        ),
      );

    return rows.map((row) => row.id);
  }

  async create(db: AppDatabase, values: NewCampaignImport): Promise<CampaignImportRow> {
    const [row] = await db.insert(campaignImports).values(values).returning();
    await notifyAccountActivity(db, [values.requestedBy]);

    if (!row) throw new Error("Insert of a campaign import returned no row");
    return row;
  }

  async update(db: AppDatabase, id: string, change: CampaignImportChange): Promise<CampaignImportRow | null> {
    const [row] = await db.update(campaignImports).set(change).where(eq(campaignImports.id, id)).returning();

    return row ?? null;
  }

  /** Changes the row only while it is in one of the states (two workers or requests never both win). */
  async updateFrom(
    db: AppDatabase,
    id: string,
    from: readonly CampaignImportRow["status"][],
    change: CampaignImportChange,
  ): Promise<CampaignImportRow | null> {
    const [row] = await db
      .update(campaignImports)
      .set(change)
      .where(and(eq(campaignImports.id, id), inArray(campaignImports.status, [...from])))
      .returning();

    return row ?? null;
  }

  async findById(db: AppDatabase, campaignId: string, id: string): Promise<CampaignImportRow | null> {
    const [row] = await db
      .select()
      .from(campaignImports)
      .where(and(eq(campaignImports.campaignId, campaignId), eq(campaignImports.id, id), notInArray(campaignImports.contentType, [CAMPAIGN_IMPORT_TYPE])));

    return row ?? null;
  }

  async findAnyById(db: AppDatabase, id: string): Promise<CampaignImportRow | null> {
    const [row] = await db.select().from(campaignImports).where(eq(campaignImports.id, id));

    return row ?? null;
  }

  /** The campaign's imports that aren't finished, locked, so two requests wait for each other. */
  async findOpen(db: AppDatabase, campaignId: string, now: Date): Promise<CampaignImportRow | null> {
    const rows = await db
      .select()
      .from(campaignImports)
      .where(
        and(
          eq(campaignImports.campaignId, campaignId),
          notInArray(campaignImports.contentType, [CAMPAIGN_IMPORT_TYPE]),
          inArray(campaignImports.status, [...OPEN_STATUSES]),
        ),
      )
      .for("update");

    // An abandoned upload or preview past its day no longer holds the campaign; the worker's own
    // steps do until they end (or the stale check ends them).
    return rows.find((row) => row.status === "CHECKING" || row.status === "APPLYING" || row.expiresAt > now) ?? null;
  }

  /** An account's import of a whole campaign. */
  async findOwnCampaignImport(db: AppDatabase, actorId: string, id: string): Promise<CampaignImportRow | null> {
    const [row] = await db
      .select()
      .from(campaignImports)
      .where(and(eq(campaignImports.id, id), eq(campaignImports.requestedBy, actorId), eq(campaignImports.contentType, CAMPAIGN_IMPORT_TYPE)));

    return row ?? null;
  }

  /** The account's imports of whole campaigns that aren't finished, locked (one at a time). */
  async findOpenCampaignImport(db: AppDatabase, actorId: string, now: Date): Promise<CampaignImportRow | null> {
    const rows = await db
      .select()
      .from(campaignImports)
      .where(
        and(
          eq(campaignImports.requestedBy, actorId),
          eq(campaignImports.contentType, CAMPAIGN_IMPORT_TYPE),
          inArray(campaignImports.status, [...OPEN_STATUSES]),
        ),
      )
      .for("update");

    return rows.find((row) => row.status === "CHECKING" || row.status === "APPLYING" || row.expiresAt > now) ?? null;
  }

  /** The account's imports of whole campaigns, newest first. */
  async listCampaignImports(db: AppDatabase, actorId: string): Promise<CampaignImportRow[]> {
    return db
      .select()
      .from(campaignImports)
      .where(and(eq(campaignImports.requestedBy, actorId), eq(campaignImports.contentType, CAMPAIGN_IMPORT_TYPE)))
      .orderBy(desc(campaignImports.createdAt), desc(campaignImports.id))
      .limit(LIST_LIMIT);
  }

  /** Of these campaigns, those an import is still building. */
  async listBuilding(db: AppDatabase, campaignIds: readonly string[]): Promise<Set<string>> {
    if (campaignIds.length === 0) return new Set();
    const rows = await db
      .select({ campaignId: campaignImports.campaignId })
      .from(campaignImports)
      .where(
        and(
          or(
            and(inArray(campaignImports.contentType, [CAMPAIGN_IMPORT_TYPE, OFFICIAL_IMPORT_TYPE]), eq(campaignImports.status, "APPLYING")),
            // Packages chosen with the campaign, built one after another.
            and(eq(campaignImports.autoConfirm, true), inArray(campaignImports.status, ["CHECKING", "APPLYING"])),
          ),
          inArray(campaignImports.campaignId, [...new Set(campaignIds)]),
        ),
      );

    return new Set(rows.flatMap((row) => (row.campaignId ? [row.campaignId] : [])));
  }

  /** Imports not yet dropped, newest first. */
  async list(db: AppDatabase, campaignId: string): Promise<CampaignImportRow[]> {
    return db
      .select()
      .from(campaignImports)
      .where(and(eq(campaignImports.campaignId, campaignId), notInArray(campaignImports.contentType, [CAMPAIGN_IMPORT_TYPE])))
      .orderBy(desc(campaignImports.createdAt), desc(campaignImports.id))
      .limit(LIST_LIMIT);
  }

  /** Imports whose time is up: their file and row go. */
  /** Imports past their time; the worker's own steps are left to the stale check. */
  async listExpired(db: AppDatabase, now: Date): Promise<CampaignImportRow[]> {
    return db
      .select()
      .from(campaignImports)
      .where(and(lt(campaignImports.expiresAt, now), notInArray(campaignImports.status, ["CHECKING", "APPLYING"])))
      .limit(200);
  }

  /** Checks and writes the worker began before `before` and never finished (by when the step began). */
  async listStale(db: AppDatabase, before: Date): Promise<CampaignImportRow[]> {
    return db
      .select()
      .from(campaignImports)
      .where(and(inArray(campaignImports.status, ["CHECKING", "APPLYING"]), lt(campaignImports.startedAt, before)))
      .limit(200);
  }

  /**
   * Marks a confirmed import as being written; null when it is no longer `APPLYING` or a run
   * began before (the caller fails it as interrupted).
   */
  async claimWrite(db: AppDatabase, id: string, now: Date): Promise<CampaignImportRow | null> {
    const [row] = await db
      .update(campaignImports)
      .set({ writeStartedAt: now })
      .where(and(eq(campaignImports.id, id), eq(campaignImports.status, "APPLYING"), isNull(campaignImports.writeStartedAt)))
      .returning();

    return row ?? null;
  }

  /** Lets go of the campaign an import was tied to, only while it is still that campaign. */
  async releaseCampaign(db: AppDatabase, id: string, campaignId: string): Promise<void> {
    await db
      .update(campaignImports)
      .set({ campaignId: null })
      .where(and(eq(campaignImports.id, id), eq(campaignImports.campaignId, campaignId)));
  }

  /** Deletes an import unless the worker is at it (checked in the same statement); false if it is. */
  async deleteUnlessRunning(db: AppDatabase, id: string): Promise<boolean> {
    const deleted = await db
      .delete(campaignImports)
      .where(and(eq(campaignImports.id, id), notInArray(campaignImports.status, ["CHECKING", "APPLYING"])))
      .returning({ id: campaignImports.id });

    return deleted.length > 0;
  }

  async delete(db: AppDatabase, ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    await db.delete(campaignImports).where(inArray(campaignImports.id, [...ids]));
  }

  // Origins

  /** The campaign's assets that came from one of these origins (asset id → origin). */
  async findByOrigins(db: AppDatabase, campaignId: string, originIds: readonly string[]): Promise<{ assetId: string; originAssetId: string }[]> {
    if (originIds.length === 0) return [];

    return db
      .select({ assetId: assetOrigins.assetId, originAssetId: assetOrigins.originAssetId })
      .from(assetOrigins)
      .where(and(eq(assetOrigins.campaignId, campaignId), inArray(assetOrigins.originAssetId, [...new Set(originIds)])));
  }

  /** The origins of assets (asset id → origin). */
  async findOriginsOf(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string>> {
    if (assetIds.length === 0) return new Map();
    const rows = await db
      .select({ assetId: assetOrigins.assetId, originAssetId: assetOrigins.originAssetId })
      .from(assetOrigins)
      .where(inArray(assetOrigins.assetId, [...assetIds]));

    return new Map(rows.map((row) => [row.assetId, row.originAssetId]));
  }

  async createOrigin(db: AppDatabase, values: { assetId: string; campaignId: string; originAssetId: string }): Promise<void> {
    await db.insert(assetOrigins).values(values).onConflictDoNothing();
  }
}
