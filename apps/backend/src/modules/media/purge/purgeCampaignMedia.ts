import { eq, inArray } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { reportErrorInContext } from "#core/log/reportError";
import type { StoragePort } from "#core/storage/index";
import {
  assetMedia,
  mediaFiles,
  mediaUploads,
  mediaVariants,
} from "#src/modules/media/domain/entities/MediaTable";

const PARALLEL_DELETES = 16;

/**
 * Deletes the campaign's files for good (see `CampaignPurge`): rows inside the transaction, the
 * objects once it committed. An object that can't be deleted then is no longer referenced, so
 * `npm run media:cleanup` removes it later (orphaned objects under `media/` and `variants/`).
 */
export function campaignMediaPurge(storage: StoragePort) {
  return async (tx: AppDatabase, campaignId: string): Promise<() => Promise<void>> => {
    const filesOfCampaign = tx
      .select({ id: mediaFiles.id })
      .from(mediaFiles)
      .where(eq(mediaFiles.campaignId, campaignId));

    await tx.delete(assetMedia).where(eq(assetMedia.campaignId, campaignId));

    const variants = await tx
      .delete(mediaVariants)
      .where(inArray(mediaVariants.mediaId, filesOfCampaign))
      .returning({ storageKey: mediaVariants.storageKey });
    const files = await tx
      .delete(mediaFiles)
      .where(eq(mediaFiles.campaignId, campaignId))
      .returning({ storageKey: mediaFiles.storageKey, objectDeletedAt: mediaFiles.objectDeletedAt });
    const uploads = await tx
      .delete(mediaUploads)
      .where(eq(mediaUploads.campaignId, campaignId))
      .returning({ storageKey: mediaUploads.storageKey, storageUploadId: mediaUploads.storageUploadId });

    const keys = [
      ...variants.map((variant) => variant.storageKey),
      ...files.filter((file) => !file.objectDeletedAt).map((file) => file.storageKey),
    ];

    const work: Array<() => Promise<void>> = [
      ...keys.map((key) => () => storage.delete(key)),
      ...uploads.map((upload) => async () => {
        await storage.abortMultipartUpload(upload.storageKey, upload.storageUploadId);
        await storage.delete(upload.storageKey);
      }),
    ];

    return async () => {
      const failed: unknown[] = [];

      // A few at a time, so a campaign with thousands of files doesn't flood the storage.
      for (let start = 0; start < work.length; start += PARALLEL_DELETES) {
        const results = await Promise.allSettled(work.slice(start, start + PARALLEL_DELETES).map((run) => run()));

        for (const result of results) {
          if (result.status === "rejected") failed.push(result.reason);
        }
      }

      if (failed.length) {
        // The rows are gone; the cleanup's sweep of unreferenced objects removes what is left.
        reportErrorInContext(failed[0], "Could not delete the objects of a deleted campaign", {
          task: "campaigns.purge",
          campaignId,
          failed: failed.length,
        });
      }
    };
  };
}
