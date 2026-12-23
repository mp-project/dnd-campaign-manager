import { and, eq, inArray, notExists } from "drizzle-orm";

import type { AccountErasureAfterCommit } from "#core/account/accountErasure";
import type { AppDatabase } from "#core/db/pool";
import { reportErrorInContext } from "#core/log/reportError";
import type { StoragePort } from "#core/storage/index";
import {
  assetMedia,
  campaignPictures,
  mediaFiles,
  mediaUploads,
  mediaVariants,
} from "#src/modules/media/domain/entities/MediaTable";

const PARALLEL_DELETES = 16;

/** Ends the picture assignments of assets deleted for good (`AccountErasure.removeAssets`). */
export async function removeAssetMedia(tx: AppDatabase, assetIds: readonly string[]): Promise<void> {
  await tx.delete(assetMedia).where(inArray(assetMedia.assetId, [...assetIds]));
}

/**
 * Deletes the files a deleted account uploaded to other campaigns that no content shows any more
 * (its portraits went with its characters, files never used): rows inside the erasure, objects once
 * it committed. Files the campaign's content shows stay with the campaign. An object that can't be
 * deleted is swept later by `npm run media:cleanup`.
 */
export function accountMediaErasure(storage: StoragePort) {
  return async (tx: AppDatabase, accountId: string): Promise<AccountErasureAfterCommit> => {
    const unused = tx
      .select({ id: mediaFiles.id })
      .from(mediaFiles)
      .where(
        and(
          eq(mediaFiles.uploadedBy, accountId),
          eq(mediaFiles.scope, "CAMPAIGN"),
          notExists(tx.select({ id: assetMedia.id }).from(assetMedia).where(eq(assetMedia.mediaId, mediaFiles.id))),
          notExists(
            tx.select({ mediaId: campaignPictures.mediaId }).from(campaignPictures).where(eq(campaignPictures.mediaId, mediaFiles.id)),
          ),
        ),
      );
    const ids = (await unused).map((file) => file.id);
    const variants = ids.length
      ? await tx.delete(mediaVariants).where(inArray(mediaVariants.mediaId, ids)).returning({ storageKey: mediaVariants.storageKey })
      : [];
    const files = ids.length
      ? await tx
          .delete(mediaFiles)
          .where(inArray(mediaFiles.id, ids))
          .returning({ storageKey: mediaFiles.storageKey, objectDeletedAt: mediaFiles.objectDeletedAt })
      : [];
    const uploads = await tx
      .delete(mediaUploads)
      .where(eq(mediaUploads.createdBy, accountId))
      .returning({ storageKey: mediaUploads.storageKey, storageUploadId: mediaUploads.storageUploadId });
    const work: Array<() => Promise<void>> = [
      ...variants.map((variant) => () => storage.delete(variant.storageKey)),
      ...files.filter((file) => !file.objectDeletedAt).map((file) => () => storage.delete(file.storageKey)),
      ...uploads.map((upload) => async () => {
        await storage.abortMultipartUpload(upload.storageKey, upload.storageUploadId);
        await storage.delete(upload.storageKey);
      }),
    ];

    return async () => {
      const failed: unknown[] = [];

      for (let start = 0; start < work.length; start += PARALLEL_DELETES) {
        const results = await Promise.allSettled(work.slice(start, start + PARALLEL_DELETES).map((run) => run()));

        for (const result of results) {
          if (result.status === "rejected") failed.push(result.reason);
        }
      }

      if (failed.length) {
        reportErrorInContext(failed[0], "Could not delete the objects of a deleted account", {
          task: "accounts.deletion",
          failed: failed.length,
        });
      }
    };
  };
}
