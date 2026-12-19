import { randomUUID } from "node:crypto";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { NotFoundError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import { warnFallback } from "#core/log/warnFallback";
import {
  assertAllowedMimeType,
  createStorageObjectKey,
  extensionFromFilename,
  normalizeFilename,
  type StoragePort,
  UploadInspectorTransform,
} from "#core/storage/index";
import { MEDIA_VARIANT_KINDS } from "#src/modules/media/domain/entities/MediaTable";
import { VARIANT_MIME_TYPES } from "#src/modules/media/domain/mediaVariantTypes";
import type { MediaFileRow, MediaRepository } from "#src/modules/media/domain/repository/MediaRepository";
import type { MediaQuotaService } from "#src/modules/media/service/MediaQuotaService";

type MediaImportConfig = {
  allowedMimeTypes: ReadonlySet<string>;
  /** With a virus scanner imported files wait as `PENDING` like uploads. */
  scanUploads?: boolean;
};

/** A file of an import as it lies in the import's ZIP file. */
type ImportedMediaFile = {
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  title: string | null;
  altText: string | null;
  durationSeconds: number | null;
  open: () => Promise<Readable>;
};

/**
 * Files that come with an import (pictures, maps, music of an exported campaign): the same type
 * checks, limits and virus scan as an upload, without the parts. The import asks whether all of
 * them fit before it starts (`assertRoomFor`), then stores them one at a time (`store`), each
 * counted again under the owner's lock.
 */
export class MediaImportService {
  constructor(
    private readonly db: AppDatabase,
    private readonly transactionManager: TransactionManager,
    private readonly repository: MediaRepository,
    private readonly storage: StoragePort,
    private readonly quota: MediaQuotaService,
    private readonly config: MediaImportConfig,
  ) {}

  /**
   * 413 when the files don't fit the campaign's or the owner's space (or one is too large for its
   * type). `totalBytes` counts files whose types aren't known yet: only against the space.
   */
  async assertRoomFor(params: {
    campaignId: string;
    viewer: Pick<RequestContext, "actorId" | "systemRole">;
    files?: readonly { mimeType: string; sizeBytes: number }[];
    totalBytes?: number;
  }): Promise<void> {
    const files = params.files ?? [];

    if (files.length === 0 && !params.totalBytes) return;
    const owner = await this.repository.findCampaignOwner(this.db, params.campaignId);

    if (!owner) throw new NotFoundError("Campaign not found");
    await this.quota.assertBatchWithinLimits(this.db, {
      campaignId: params.campaignId,
      ownerUserId: owner.ownerUserId,
      limits: await this.quota.findLimits(owner.ownerUserId),
      files,
      extraBytes: params.totalBytes ?? 0,
      now: new Date(),
      revealLimits: this.quota.maySeeUsage(owner, params.viewer),
    });
  }

  /** Stores one file and creates its row; answers the new file's id. */
  async store(params: {
    campaignId: string;
    viewer: Pick<RequestContext, "actorId" | "systemRole"> & { actorId: string };
    file: ImportedMediaFile;
  }): Promise<string> {
    const { campaignId, viewer, file } = params;
    const mimeType = assertAllowedMimeType(file.mimeType, this.config.allowedMimeTypes);
    const id = randomUUID();
    const originalName = normalizeFilename(file.originalName).slice(0, 255) || "file";
    const { key } = createStorageObjectKey({
      namespace: "media",
      ownerId: campaignId,
      objectId: id,
      extension: extensionFromFilename(originalName),
    });
    const inspector = new UploadInspectorTransform({
      declaredMimeType: mimeType,
      allowedMimeTypes: this.config.allowedMimeTypes,
      maxBytes: file.sizeBytes,
    });

    await this.assertRoomFor({ campaignId, viewer, files: [{ mimeType, sizeBytes: file.sizeBytes }] });
    try {
      const source = await file.open();

      await Promise.all([
        pipeline(source, inspector),
        this.storage.put({ key, stream: inspector, contentType: mimeType, contentLength: file.sizeBytes }),
      ]);

      const inspection = inspector.getResult();

      await this.transactionManager.inTransaction(async (tx) => {
        const locked = await this.repository.lockCampaignWithOwner(tx, campaignId);

        if (!locked) throw new NotFoundError("Campaign not found");
        await this.quota.lockForUpload(tx, { ownerUserId: locked.ownerUserId, actorId: viewer.actorId });
        // Counted again under the lock: other uploads may have taken the space meanwhile.
        await this.quota.assertBatchWithinLimits(tx, {
          campaignId,
          ownerUserId: locked.ownerUserId,
          limits: await this.quota.findLimits(locked.ownerUserId),
          files: [{ mimeType, sizeBytes: inspection.contentLength }],
          now: new Date(),
          revealLimits: this.quota.maySeeUsage(locked, viewer),
        });
        await this.repository.createFile(tx, {
          id,
          campaignId,
          scope: "CAMPAIGN",
          storageKey: key,
          originalName,
          mimeType: inspection.contentType,
          sizeBytes: inspection.contentLength,
          sha256: inspection.sha256,
          status: this.config.scanUploads ? "PENDING" : "READY",
          uploadedBy: viewer.actorId,
          durationSeconds:
            inspection.contentType.startsWith("audio/") || inspection.contentType.startsWith("video/")
              ? file.durationSeconds
              : null,
          title: file.title,
          altText: file.altText,
          createdBy: viewer.actorId,
          updatedBy: viewer.actorId,
        });
        if (VARIANT_MIME_TYPES.has(inspection.contentType)) {
          await this.repository.createVariants(
            tx,
            MEDIA_VARIANT_KINDS.map((kind) => ({
              mediaId: id,
              kind,
              storageKey: `variants/${id}/${kind.toLowerCase()}.webp`,
              mimeType: "image/webp",
              createdBy: viewer.actorId,
              updatedBy: viewer.actorId,
            })),
          );
        }
      });

      return id;
    } catch (error) {
      // Cleanup only; the original error is the answer.
      await this.storage
        .delete(key)
        .catch((cleanupError: unknown) => warnFallback(cleanupError, "Could not delete an imported object", { key }));
      throw error;
    }
  }

  /** The campaign's stored file holding these bytes (the oldest), if it has one. */
  async findStored(params: { campaignId: string; sha256: string; mimeType: string }): Promise<string | null> {
    return (await this.repository.findCampaignFileByHash(this.db, params))?.id ?? null;
  }

  /** The shared (global) files among these ids: content of any campaign refers to them as they are. */
  async sharedAmong(mediaIds: readonly string[]): Promise<Set<string>> {
    return new Set((await this.repository.listSharedFiles(this.db, { ids: mediaIds })).map((file) => file.id));
  }

  /**
   * Freezes files of a campaign (a workbench's pictures and music in an official version) as
   * shared files: one global copy per content (the same bytes once, whichever version or workbench
   * brings them), which campaigns refer to without counting it towards their space. Files that
   * aren't delivered (being scanned, blocked, deleted) are left out. Answers the shared file of
   * each campaign file.
   */
  async freezeShared(params: { campaignId: string; mediaIds: readonly string[]; actorId: string }): Promise<Map<string, MediaFileRow>> {
    const result = new Map<string, MediaFileRow>();
    const files = (await this.repository.listFilesByIds(this.db, [...new Set(params.mediaIds)])).filter(
      (file) => file.campaignId === params.campaignId && file.status === "READY" && !file.objectDeletedAt,
    );

    for (const file of files) {
      const [existing] = await this.repository.listSharedFiles(this.db, { sha256: file.sha256, mimeType: file.mimeType });

      if (existing) {
        result.set(file.id, existing);
        continue;
      }
      const id = randomUUID();
      const key = `official/media/${id}${extensionFromFilename(file.originalName) ?? ""}`;

      await this.storage.put({ key, stream: await this.storage.getStream(file.storageKey), contentType: file.mimeType, contentLength: file.sizeBytes });
      try {
        await this.transactionManager.inTransaction(async (tx) => {
          await this.repository.createFile(tx, {
            id,
            campaignId: null,
            scope: "SYSTEM",
            storageKey: key,
            originalName: file.originalName,
            mimeType: file.mimeType,
            sizeBytes: file.sizeBytes,
            sha256: file.sha256,
            width: file.width,
            height: file.height,
            durationSeconds: file.durationSeconds,
            status: "READY",
            scannedAt: file.scannedAt,
            uploadedBy: params.actorId,
            title: file.title,
            altText: file.altText,
            createdBy: params.actorId,
            updatedBy: params.actorId,
          });
          if (VARIANT_MIME_TYPES.has(file.mimeType)) {
            await this.repository.createVariants(
              tx,
              MEDIA_VARIANT_KINDS.map((kind) => ({
                mediaId: id,
                kind,
                storageKey: `variants/${id}/${kind.toLowerCase()}.webp`,
                mimeType: "image/webp",
                createdBy: params.actorId,
                updatedBy: params.actorId,
              })),
            );
          }
        });
      } catch (error) {
        // Cleanup only; the original error is the answer.
        await this.storage
          .delete(key)
          .catch((cleanupError: unknown) => warnFallback(cleanupError, "Could not delete a shared copy", { key }));
        throw error;
      }
      const [created] = await this.repository.listSharedFiles(this.db, { ids: [id] });

      if (created) result.set(file.id, created);
    }

    return result;
  }
}
