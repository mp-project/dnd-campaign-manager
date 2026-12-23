import { and, asc, desc, eq, exists, gt, gte, inArray, isNotNull, isNull, like, lt, lte, ne, not, notInArray, or, sql, type SQL } from "drizzle-orm";

import { ascendingAfter } from "#core/db/keyset";
import type { AppDatabase } from "#core/db/pool";
import { decodeStringCursor } from "#core/http/listResponse";
import { campaigns } from "#src/modules/campaigns/domain/entities/CampaignsTable";
import {
  assetMedia,
  campaignPictures,
  mediaFiles,
  mediaUploads,
  mediaVariants,
} from "#src/modules/media/domain/entities/MediaTable";

export type MediaFileRow = typeof mediaFiles.$inferSelect;
export type AssetMediaRow = typeof assetMedia.$inferSelect;
export type MediaUploadRow = typeof mediaUploads.$inferSelect;
export type MediaVariantRow = typeof mediaVariants.$inferSelect;
export type CampaignOwner = { ownerUserId: string };
export type AssetMediaWithFile = { assignment: AssetMediaRow; file: MediaFileRow };

export type MediaFilePage = {
  items: MediaFileRow[];
  hasMore: boolean;
};

const WITH_ASSET = "WITH_ASSET";

/**
 * Assignments only change through the history. Files are written directly: nobody can edit them, so
 * there is nothing to restore, and their status only records the course of the upload.
 */
export class MediaRepository {
  /** The pictures of these campaigns whose file isn't deleted, by campaign id. */
  async listCampaignPictures(db: AppDatabase, campaignIds: readonly string[]): Promise<Map<string, MediaFileRow>> {
    if (campaignIds.length === 0) return new Map();
    const rows = await db
      .select({ campaignId: campaignPictures.campaignId, file: mediaFiles })
      .from(campaignPictures)
      .innerJoin(mediaFiles, eq(mediaFiles.id, campaignPictures.mediaId))
      .where(and(inArray(campaignPictures.campaignId, [...campaignIds]), isNull(mediaFiles.deletedAt)));

    return new Map(rows.map((row) => [row.campaignId, row.file]));
  }

  async setCampaignPicture(db: AppDatabase, campaignId: string, mediaId: string | null, actorId: string): Promise<void> {
    if (mediaId === null) {
      await db.delete(campaignPictures).where(eq(campaignPictures.campaignId, campaignId));
      return;
    }
    await db
      .insert(campaignPictures)
      .values({ campaignId, mediaId, updatedBy: actorId })
      .onConflictDoUpdate({ target: campaignPictures.campaignId, set: { mediaId, updatedBy: actorId, updatedAt: new Date() } });
  }

  async findFileById(db: AppDatabase, mediaId: string): Promise<MediaFileRow | null> {
    const [row] = await db
      .select()
      .from(mediaFiles)
      .where(and(eq(mediaFiles.id, mediaId), isNull(mediaFiles.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  /**
   * Shared (global) files: delivered, not deleted. `sha256` and `mimeType` find the one holding
   * these bytes, `ids` those among these ids.
   */
  async listSharedFiles(
    db: AppDatabase,
    by: { ids: readonly string[] } | { sha256: string; mimeType: string },
  ): Promise<MediaFileRow[]> {
    if ("ids" in by && by.ids.length === 0) return [];

    return db
      .select()
      .from(mediaFiles)
      .where(
        and(
          eq(mediaFiles.scope, "SYSTEM"),
          eq(mediaFiles.status, "READY"),
          isNull(mediaFiles.deletedAt),
          isNull(mediaFiles.objectDeletedAt),
          "ids" in by
            ? inArray(mediaFiles.id, [...new Set(by.ids)])
            : and(eq(mediaFiles.sha256, by.sha256), eq(mediaFiles.mimeType, by.mimeType)),
        ),
      )
      .orderBy(asc(mediaFiles.createdAt), asc(mediaFiles.id));
  }

  /** The campaign's oldest file holding these bytes that content may show (delivered or still scanned). */
  async findCampaignFileByHash(
    db: AppDatabase,
    by: { campaignId: string; sha256: string; mimeType: string },
  ): Promise<MediaFileRow | null> {
    const [row] = await db
      .select()
      .from(mediaFiles)
      .where(
        and(
          eq(mediaFiles.campaignId, by.campaignId),
          eq(mediaFiles.scope, "CAMPAIGN"),
          eq(mediaFiles.sha256, by.sha256),
          eq(mediaFiles.mimeType, by.mimeType),
          inArray(mediaFiles.status, ["READY", "PENDING"]),
          isNull(mediaFiles.deletedAt),
          isNull(mediaFiles.objectDeletedAt),
        ),
      )
      .orderBy(asc(mediaFiles.createdAt), asc(mediaFiles.id))
      .limit(1);

    return row ?? null;
  }

  async listFilesByIds(db: AppDatabase, mediaIds: string[]): Promise<MediaFileRow[]> {
    if (mediaIds.length === 0) {
      return [];
    }

    return db
      .select()
      .from(mediaFiles)
      .where(and(inArray(mediaFiles.id, mediaIds), isNull(mediaFiles.deletedAt)));
  }

  /** Blocks attaching until the deletion is done, so counting afterwards misses nothing. */
  async lockFileForDelete(db: AppDatabase, mediaId: string): Promise<MediaFileRow | null> {
    const [row] = await db
      .select()
      .from(mediaFiles)
      .where(and(eq(mediaFiles.id, mediaId), isNull(mediaFiles.deletedAt)))
      .for("update");

    return row ?? null;
  }

  /** Keeps the file from being deleted until the transaction ends. */
  async lockFileForUse(db: AppDatabase, mediaId: string): Promise<MediaFileRow | null> {
    const [row] = await db
      .select()
      .from(mediaFiles)
      .where(and(eq(mediaFiles.id, mediaId), isNull(mediaFiles.deletedAt)))
      .for("share");

    return row ?? null;
  }

  async createFile(db: AppDatabase, values: typeof mediaFiles.$inferInsert): Promise<void> {
    await db.insert(mediaFiles).values(values);
  }

  async deleteFile(db: AppDatabase, mediaId: string, actorId: string): Promise<void> {
    const now = new Date();

    await db
      .update(mediaFiles)
      .set({ deletedAt: now, updatedAt: now, updatedBy: actorId })
      .where(eq(mediaFiles.id, mediaId));
  }

  async updateFileObjectDeleted(db: AppDatabase, mediaId: string): Promise<void> {
    await db
      .update(mediaFiles)
      .set({ objectDeletedAt: new Date() })
      .where(eq(mediaFiles.id, mediaId));
  }

  /** With `onAssetIds`: only ready files that players see on one of these assets. */
  async listFilesPage(
    db: AppDatabase,
    filter: {
      campaignId: string;
      limit: number;
      cursor?: string | undefined;
      onAssetIds?: readonly string[] | undefined;
      /** Leaves out files attached only to these assets (content private to somebody else). */
      hiddenAssetIds?: readonly string[] | undefined;
      /** Only files of this kind (by the start of their type). */
      kind?: "image" | "audio" | undefined;
    },
  ): Promise<MediaFilePage> {
    if (filter.onAssetIds?.length === 0) {
      return { items: [], hasMore: false };
    }

    const rows = await db
      .select()
      .from(mediaFiles)
      .where(
        and(
          isNull(mediaFiles.deletedAt),
          filter.onAssetIds
            ? and(eq(mediaFiles.status, "READY"), this.playerSeesOn(filter.onAssetIds))
            : eq(mediaFiles.campaignId, filter.campaignId),
          filter.hiddenAssetIds?.length ? not(this.onlyOn(filter.hiddenAssetIds)) : undefined,
          filter.kind ? like(mediaFiles.mimeType, `${filter.kind}/%`) : undefined,
          ascendingAfter(filter.cursor, decodeStringCursor, mediaFiles.originalName, mediaFiles.id),
        ),
      )
      .orderBy(asc(mediaFiles.originalName), asc(mediaFiles.id))
      .limit(filter.limit + 1);

    return { items: rows.slice(0, filter.limit), hasMore: rows.length > filter.limit };
  }

  /** Active assignments per file; `excludeAssetIds` leaves out those on assets the viewer can't know. */
  async countAssignments(
    db: AppDatabase,
    mediaIds: readonly string[],
    excludeAssetIds: readonly string[] = [],
  ): Promise<Map<string, number>> {
    if (mediaIds.length === 0) {
      return new Map();
    }

    const rows = await db
      .select({ mediaId: assetMedia.mediaId, total: sql<number>`count(*)::int` })
      .from(assetMedia)
      .where(
        and(
          inArray(assetMedia.mediaId, [...mediaIds]),
          isNull(assetMedia.deletedAt),
          excludeAssetIds.length > 0 ? notInArray(assetMedia.assetId, [...excludeAssetIds]) : undefined,
        ),
      )
      .groupBy(assetMedia.mediaId);

    return new Map(rows.map((row) => [row.mediaId, row.total]));
  }

  /** Per file every asset it is actively attached to, whatever the assignment's visibility. */
  async listAssetIdsOfFiles(
    db: AppDatabase,
    mediaIds: readonly string[],
  ): Promise<Map<string, string[]>> {
    const result = new Map<string, string[]>();

    if (mediaIds.length === 0) {
      return result;
    }

    const rows = await db
      .select({ mediaId: assetMedia.mediaId, assetId: assetMedia.assetId })
      .from(assetMedia)
      .where(and(inArray(assetMedia.mediaId, [...mediaIds]), isNull(assetMedia.deletedAt)));

    for (const row of rows) {
      result.set(row.mediaId, [...(result.get(row.mediaId) ?? []), row.assetId]);
    }

    return result;
  }

  /** Per file the assets it is attached to for players. */
  async listPlayerAssetIdsOfFiles(
    db: AppDatabase,
    params: { campaignId: string; mediaIds: string[] },
  ): Promise<Map<string, string[]>> {
    const result = new Map<string, string[]>();

    if (params.mediaIds.length === 0) {
      return result;
    }

    const rows = await db
      .select({ mediaId: assetMedia.mediaId, assetId: assetMedia.assetId })
      .from(assetMedia)
      .where(
        and(
          eq(assetMedia.campaignId, params.campaignId),
          inArray(assetMedia.mediaId, params.mediaIds),
          eq(assetMedia.visibility, WITH_ASSET),
          isNull(assetMedia.deletedAt),
        ),
      );

    for (const row of rows) {
      result.set(row.mediaId, [...(result.get(row.mediaId) ?? []), row.assetId]);
    }

    return result;
  }

  async findAssignmentById(db: AppDatabase, assignmentId: string): Promise<AssetMediaRow | null> {
    const [row] = await db
      .select()
      .from(assetMedia)
      .where(and(eq(assetMedia.id, assignmentId), isNull(assetMedia.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  async findPrimaryAssignment(
    db: AppDatabase,
    params: Pick<AssetMediaRow, "assetId" | "role" | "language"> & { exceptId?: string },
  ): Promise<AssetMediaRow | null> {
    const [row] = await db
      .select()
      .from(assetMedia)
      .where(
        and(
          eq(assetMedia.assetId, params.assetId),
          eq(assetMedia.role, params.role),
          params.language ? eq(assetMedia.language, params.language) : isNull(assetMedia.language),
          eq(assetMedia.isPrimary, true),
          isNull(assetMedia.deletedAt),
          params.exceptId ? ne(assetMedia.id, params.exceptId) : undefined,
        ),
      )
      .limit(1);

    return row ?? null;
  }

  async listAssignmentsOfAsset(db: AppDatabase, assetId: string): Promise<AssetMediaWithFile[]> {
    return db
      .select({ assignment: assetMedia, file: mediaFiles })
      .from(assetMedia)
      .innerJoin(mediaFiles, eq(mediaFiles.id, assetMedia.mediaId))
      .where(
        and(
          eq(assetMedia.assetId, assetId),
          isNull(assetMedia.deletedAt),
          isNull(mediaFiles.deletedAt),
        ),
      )
      .orderBy(asc(assetMedia.role), asc(assetMedia.displayOrder), asc(assetMedia.id));
  }

  /** The active assignments of one role on many assets, by asset and order (tracks of playlists). */
  async listAssignmentsOfAssets(
    db: AppDatabase,
    assetIds: readonly string[],
    role: AssetMediaRow["role"],
  ): Promise<AssetMediaWithFile[]> {
    if (assetIds.length === 0) return [];

    return db
      .select({ assignment: assetMedia, file: mediaFiles })
      .from(assetMedia)
      .innerJoin(mediaFiles, eq(mediaFiles.id, assetMedia.mediaId))
      .where(
        and(
          inArray(assetMedia.assetId, [...assetIds]),
          eq(assetMedia.role, role),
          isNull(assetMedia.deletedAt),
          isNull(mediaFiles.deletedAt),
        ),
      )
      .orderBy(asc(assetMedia.assetId), asc(assetMedia.displayOrder), asc(assetMedia.id));
  }

  /**
   * The cover pictures (or maps, `role`) of many assets that can be delivered (file `READY`), the primary one of an
   * asset first, then by order: the first row of an asset is its cover.
   */
  /** Covers and further pictures (`GALLERY`) of many assets that are ready: cover first, then by order. */
  async listPicturesOfAssets(db: AppDatabase, assetIds: readonly string[]): Promise<AssetMediaWithFile[]> {
    if (assetIds.length === 0) return [];

    return db
      .select({ assignment: assetMedia, file: mediaFiles })
      .from(assetMedia)
      .innerJoin(mediaFiles, eq(mediaFiles.id, assetMedia.mediaId))
      .where(
        and(
          inArray(assetMedia.assetId, [...assetIds]),
          inArray(assetMedia.role, ["COVER", "GALLERY"]),
          eq(assetMedia.isImage, true),
          isNull(assetMedia.deletedAt),
          isNull(mediaFiles.deletedAt),
          eq(mediaFiles.status, "READY"),
        ),
      )
      .orderBy(asc(assetMedia.assetId), asc(assetMedia.role), desc(assetMedia.isPrimary), asc(assetMedia.displayOrder), asc(assetMedia.id));
  }

  async listCoversOfAssets(
    db: AppDatabase,
    assetIds: readonly string[],
    role: "COVER" | "MAP" | "BATTLEMAP" = "COVER",
  ): Promise<AssetMediaWithFile[]> {
    if (assetIds.length === 0) return [];

    return db
      .select({ assignment: assetMedia, file: mediaFiles })
      .from(assetMedia)
      .innerJoin(mediaFiles, eq(mediaFiles.id, assetMedia.mediaId))
      .where(
        and(
          inArray(assetMedia.assetId, [...assetIds]),
          eq(assetMedia.role, role),
          eq(assetMedia.isImage, true),
          isNull(assetMedia.deletedAt),
          isNull(mediaFiles.deletedAt),
          eq(mediaFiles.status, "READY"),
        ),
      )
      .orderBy(asc(assetMedia.assetId), desc(assetMedia.isPrimary), asc(assetMedia.displayOrder), asc(assetMedia.id));
  }

  // ---------------------------------------------------------------------------
  // Limits
  // ---------------------------------------------------------------------------

  async findCampaignOwner(db: AppDatabase, campaignId: string): Promise<CampaignOwner | null> {
    const [row] = await this.selectCampaignOwner(db, campaignId);

    return row ?? null;
  }

  /** Makes uploads to the same campaign wait, so several can't use the same free space. */
  async lockCampaignWithOwner(db: AppDatabase, campaignId: string): Promise<CampaignOwner | null> {
    const [row] = await this.selectCampaignOwner(db, campaignId).for("no key update");

    return row ?? null;
  }

  /** Files and running uploads of the campaign. */
  async sumCampaignUsage(db: AppDatabase, campaignId: string, now: Date): Promise<number> {
    const [files] = await db
      .select({ total: sql<string>`coalesce(sum(${mediaFiles.sizeBytes}), 0)::text` })
      .from(mediaFiles)
      .where(
        and(
          eq(mediaFiles.campaignId, campaignId),
          isNull(mediaFiles.deletedAt),
          ne(mediaFiles.status, "FAILED"),
        ),
      );
    const [uploads] = await db
      .select({ total: sql<string>`coalesce(sum(${mediaUploads.sizeBytes}), 0)::text` })
      .from(mediaUploads)
      .where(and(eq(mediaUploads.campaignId, campaignId), gt(mediaUploads.expiresAt, now)));

    return Number(files?.total ?? 0) + Number(uploads?.total ?? 0);
  }

  /** Files and running uploads of every campaign the account owns, archived ones included. */
  async sumOwnerUsage(db: AppDatabase, ownerUserId: string, now: Date): Promise<number> {
    const owned = db.select({ id: campaigns.id }).from(campaigns).where(eq(campaigns.ownerUserId, ownerUserId));
    const [files] = await db
      .select({ total: sql<string>`coalesce(sum(${mediaFiles.sizeBytes}), 0)::text` })
      .from(mediaFiles)
      .where(
        and(
          inArray(mediaFiles.campaignId, owned),
          isNull(mediaFiles.deletedAt),
          ne(mediaFiles.status, "FAILED"),
        ),
      );
    const [uploads] = await db
      .select({ total: sql<string>`coalesce(sum(${mediaUploads.sizeBytes}), 0)::text` })
      .from(mediaUploads)
      .where(and(inArray(mediaUploads.campaignId, owned), gt(mediaUploads.expiresAt, now)));

    return Number(files?.total ?? 0) + Number(uploads?.total ?? 0);
  }

  /** Per campaign the account owns (archived ones too): its files and running uploads, by name. */
  async listOwnerCampaignUsage(
    db: AppDatabase,
    ownerUserId: string,
    now: Date,
  ): Promise<{ campaignId: string; name: string; archived: boolean; used: number }[]> {
    const files = sql<string>`coalesce((select sum(${mediaFiles.sizeBytes}) from ${mediaFiles}
      where ${mediaFiles.campaignId} = ${campaigns.id} and ${mediaFiles.deletedAt} is null
      and ${mediaFiles.status} <> 'FAILED'), 0)`;
    const uploads = sql<string>`coalesce((select sum(${mediaUploads.sizeBytes}) from ${mediaUploads}
      where ${mediaUploads.campaignId} = ${campaigns.id} and ${mediaUploads.expiresAt} > ${now}), 0)`;
    const rows = await db
      .select({
        campaignId: campaigns.id,
        name: campaigns.name,
        archived: sql<boolean>`${campaigns.archivedAt} is not null`,
        used: sql<string>`(${files} + ${uploads})::text`,
      })
      .from(campaigns)
      .where(eq(campaigns.ownerUserId, ownerUserId))
      .orderBy(asc(campaigns.name), asc(campaigns.id));

    return rows.map((row) => ({ ...row, used: Number(row.used) }));
  }

  /** Uploads the account announced and hasn't finished or aborted yet, in any campaign. */
  async countOpenUploadsBy(db: AppDatabase, actorId: string, now: Date): Promise<number> {
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(mediaUploads)
      .where(and(eq(mediaUploads.createdBy, actorId), gt(mediaUploads.expiresAt, now)));

    return row?.count ?? 0;
  }

  private selectCampaignOwner(db: AppDatabase, campaignId: string) {
    return db
      .select({ ownerUserId: campaigns.ownerUserId })
      .from(campaigns)
      .where(eq(campaigns.id, campaignId))
      .limit(1);
  }

  // ---------------------------------------------------------------------------
  // Uploads
  // ---------------------------------------------------------------------------

  async createUpload(db: AppDatabase, values: typeof mediaUploads.$inferInsert): Promise<MediaUploadRow> {
    const [row] = await db.insert(mediaUploads).values(values).returning();

    return row!;
  }

  async findUploadById(db: AppDatabase, uploadId: string): Promise<MediaUploadRow | null> {
    const [row] = await db
      .select()
      .from(mediaUploads)
      .where(eq(mediaUploads.id, uploadId))
      .limit(1);

    return row ?? null;
  }

  /** Only one request can finish an upload; returns null for all others. */
  async updateUploadToCompleting(
    db: AppDatabase,
    uploadId: string,
    now: Date,
  ): Promise<MediaUploadRow | null> {
    const [row] = await db
      .update(mediaUploads)
      .set({ status: "COMPLETING", updatedAt: now })
      .where(
        and(
          eq(mediaUploads.id, uploadId),
          eq(mediaUploads.status, "ACTIVE"),
          gt(mediaUploads.expiresAt, now),
        ),
      )
      .returning();

    return row ?? null;
  }

  async updateUploadToActive(db: AppDatabase, uploadId: string): Promise<void> {
    await db
      .update(mediaUploads)
      .set({ status: "ACTIVE", updatedAt: new Date() })
      .where(eq(mediaUploads.id, uploadId));
  }

  async deleteUpload(db: AppDatabase, uploadId: string): Promise<void> {
    await db.delete(mediaUploads).where(eq(mediaUploads.id, uploadId));
  }

  /** Uploads past their time, and completions interrupted `staleCompletionBefore` (their parts may be joined). */
  async listExpiredUploads(db: AppDatabase, now: Date, limit: number, staleCompletionBefore?: Date): Promise<MediaUploadRow[]> {
    const expired = lt(mediaUploads.expiresAt, now);
    const where = staleCompletionBefore
      ? or(expired, and(eq(mediaUploads.status, "COMPLETING"), lt(mediaUploads.updatedAt, staleCompletionBefore)))
      : expired;
    return db.select().from(mediaUploads).where(where).limit(limit);
  }

  // ---------------------------------------------------------------------------
  // Variants
  // ---------------------------------------------------------------------------

  async createVariants(db: AppDatabase, values: (typeof mediaVariants.$inferInsert)[]): Promise<void> {
    if (values.length > 0) {
      await db.insert(mediaVariants).values(values);
    }
  }

  async listReadyVariants(
    db: AppDatabase,
    mediaIds: string[],
    kind: MediaVariantRow["kind"],
  ): Promise<MediaVariantRow[]> {
    if (mediaIds.length === 0) {
      return [];
    }

    return db
      .select()
      .from(mediaVariants)
      .where(
        and(
          inArray(mediaVariants.mediaId, mediaIds),
          eq(mediaVariants.kind, kind),
          eq(mediaVariants.status, "READY"),
        ),
      );
  }

  async listVariantsOfFile(db: AppDatabase, mediaId: string): Promise<MediaVariantRow[]> {
    return db.select().from(mediaVariants).where(eq(mediaVariants.mediaId, mediaId));
  }

  /**
   * Claims the open variants of one file, so the worker reads the original only once. Jobs of a
   * crashed worker become available again after `staleBefore`, until they used up their attempts.
   */
  /**
   * The oldest file waiting for its virus scan whose time has come, leased until `leaseUntil` so a
   * second worker leaves it alone (a crashed scan is picked up again after the lease).
   */
  async claimNextScan(db: AppDatabase, params: { now: Date; leaseUntil: Date }): Promise<MediaFileRow | null> {
    const [next] = await db
      .select({ id: mediaFiles.id })
      .from(mediaFiles)
      .where(
        and(
          eq(mediaFiles.status, "PENDING"),
          isNull(mediaFiles.deletedAt),
          or(isNull(mediaFiles.scanAfter), lte(mediaFiles.scanAfter, params.now)),
        ),
      )
      .orderBy(asc(mediaFiles.createdAt))
      .limit(1)
      .for("update", { skipLocked: true });

    if (!next) return null;

    const [row] = await db
      .update(mediaFiles)
      .set({ scanAfter: params.leaseUntil })
      .where(eq(mediaFiles.id, next.id))
      .returning();

    return row ?? null;
  }

  /** Records the outcome of a scan on a file that is still waiting for it; false otherwise. */
  async updateFileScan(
    db: AppDatabase,
    mediaId: string,
    values: Partial<Pick<MediaFileRow, "status" | "scanAttempts" | "scanAfter" | "scannedAt" | "objectDeletedAt">>,
  ): Promise<boolean> {
    const rows = await db
      .update(mediaFiles)
      .set({ ...values, updatedAt: new Date() })
      .where(and(eq(mediaFiles.id, mediaId), eq(mediaFiles.status, "PENDING")))
      .returning({ id: mediaFiles.id });

    return rows.length > 0;
  }

  /** Variants that will never be made (their file was refused). */
  async updateVariantsOfFileFailed(db: AppDatabase, mediaId: string): Promise<void> {
    await db
      .update(mediaVariants)
      .set({ status: "FAILED", updatedAt: new Date() })
      .where(eq(mediaVariants.mediaId, mediaId));
  }

  async claimNextVariants(
    db: AppDatabase,
    params: { now: Date; staleBefore: Date; maxAttempts: number },
  ): Promise<MediaVariantRow[]> {
    const claimable = and(
      lt(mediaVariants.attempts, params.maxAttempts),
      or(
        eq(mediaVariants.status, "PENDING"),
        and(eq(mediaVariants.status, "PROCESSING"), lt(mediaVariants.lockedAt, params.staleBefore)),
      ),
    );
    // Only files that passed the scan (or need none) are opened by the image library.
    const ofReadyFile = exists(
      db
        .select({ id: mediaFiles.id })
        .from(mediaFiles)
        .where(and(eq(mediaFiles.id, mediaVariants.mediaId), eq(mediaFiles.status, "READY"))),
    );
    const [next] = await db
      .select({ mediaId: mediaVariants.mediaId })
      .from(mediaVariants)
      .where(and(claimable, ofReadyFile))
      .orderBy(asc(mediaVariants.createdAt))
      .limit(1)
      .for("update", { skipLocked: true });

    if (!next) {
      return [];
    }

    return db
      .update(mediaVariants)
      .set({
        status: "PROCESSING",
        lockedAt: params.now,
        attempts: sql`${mediaVariants.attempts} + 1`,
        updatedAt: params.now,
      })
      .where(and(eq(mediaVariants.mediaId, next.mediaId), claimable))
      .returning();
  }

  async updateVariant(
    db: AppDatabase,
    variantId: string,
    values: Partial<typeof mediaVariants.$inferInsert>,
  ): Promise<void> {
    await db
      .update(mediaVariants)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(mediaVariants.id, variantId));
  }

  async updateVariantsExhausted(
    db: AppDatabase,
    params: { staleBefore: Date; maxAttempts: number },
  ): Promise<void> {
    await db
      .update(mediaVariants)
      .set({ status: "FAILED", updatedAt: new Date() })
      .where(
        and(
          eq(mediaVariants.status, "PROCESSING"),
          lt(mediaVariants.lockedAt, params.staleBefore),
          gte(mediaVariants.attempts, params.maxAttempts),
        ),
      );
  }

  async updateFileDimensions(
    db: AppDatabase,
    mediaId: string,
    dimensions: { width: number; height: number },
  ): Promise<void> {
    await db
      .update(mediaFiles)
      .set({ ...dimensions, updatedAt: new Date() })
      .where(eq(mediaFiles.id, mediaId));
  }

  // ---------------------------------------------------------------------------
  // Cleanup
  // ---------------------------------------------------------------------------

  async listFilesWithObjectToDelete(db: AppDatabase, limit: number): Promise<MediaFileRow[]> {
    return db
      .select()
      .from(mediaFiles)
      .where(
        and(
          or(isNotNull(mediaFiles.deletedAt), eq(mediaFiles.status, "QUARANTINED")),
          isNull(mediaFiles.objectDeletedAt),
        ),
      )
      .limit(limit);
  }

  /** A failed upload has no use for its object anymore; one being finished still needs it. */
  async isStorageKeyInUse(db: AppDatabase, storageKey: string): Promise<boolean> {
    const [upload] = await db
      .select({ id: mediaUploads.id })
      .from(mediaUploads)
      .where(eq(mediaUploads.storageKey, storageKey))
      .limit(1);

    if (upload) {
      return true;
    }

    const [row] = await db
      .select({ id: mediaFiles.id })
      .from(mediaFiles)
      .where(
        and(
          eq(mediaFiles.storageKey, storageKey),
          ne(mediaFiles.status, "FAILED"),
          isNull(mediaFiles.objectDeletedAt),
        ),
      )
      .limit(1);

    return row !== undefined;
  }

  async isVariantKeyInUse(db: AppDatabase, storageKey: string): Promise<boolean> {
    const [row] = await db
      .select({ id: mediaVariants.id })
      .from(mediaVariants)
      .innerJoin(mediaFiles, eq(mediaFiles.id, mediaVariants.mediaId))
      .where(and(eq(mediaVariants.storageKey, storageKey), isNull(mediaFiles.deletedAt)))
      .limit(1);

    return row !== undefined;
  }

  /** The file is attached, and only to these assets. */
  private onlyOn(assetIds: readonly string[]): SQL {
    const active = (onAssets: SQL) => sql`exists (select 1 from ${assetMedia} where ${and(
      eq(assetMedia.mediaId, mediaFiles.id),
      isNull(assetMedia.deletedAt),
      onAssets,
    )})`;

    return and(
      active(inArray(assetMedia.assetId, [...assetIds])),
      not(active(notInArray(assetMedia.assetId, [...assetIds]))),
    ) as SQL;
  }

  private playerSeesOn(assetIds: readonly string[]): SQL {
    return sql`exists (select 1 from ${assetMedia} where ${and(
      eq(assetMedia.mediaId, mediaFiles.id),
      inArray(assetMedia.assetId, [...assetIds]),
      eq(assetMedia.visibility, WITH_ASSET),
      isNull(assetMedia.deletedAt),
    )})`;
  }
}
