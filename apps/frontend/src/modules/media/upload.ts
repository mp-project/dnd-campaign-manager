import { logger } from "@/core/log";

import { abortMediaUpload, completeMediaUpload, createMediaUpload, type MediaFile, uploadMediaPart } from "./api";

/**
 * Uploads one file the way the API takes it: announce (size and type are checked before any byte
 * is sent), the parts one after the other in the size the announcement names, then complete. A
 * failure gives the upload up, so it doesn't stay open against the account's open uploads, and is
 * thrown as it came (an `ApiError` for the page to translate). `durationSeconds` is the playing time
 * the browser read from an audio file; `assetId` names the content the file is for (players upload
 * only for content they write, their characters).
 */
export async function uploadMediaFile(
  campaignId: string,
  file: File,
  onProgress?: (sentBytes: number, totalBytes: number) => void,
  details: { durationSeconds?: number; assetId?: string } = {},
): Promise<MediaFile> {
  const upload = await createMediaUpload(campaignId, {
    originalName: file.name,
    mimeType: file.type || "application/octet-stream",
    sizeBytes: file.size,
    ...(details.durationSeconds === undefined ? {} : { durationSeconds: details.durationSeconds }),
    ...(details.assetId === undefined ? {} : { assetId: details.assetId }),
  });

  try {
    for (let part = 1; part <= upload.partCount; part += 1) {
      const start = (part - 1) * upload.partSizeBytes;
      const end = Math.min(start + upload.partSizeBytes, file.size);
      await uploadMediaPart(campaignId, upload.id, part, file.slice(start, end));
      onProgress?.(end, file.size);
    }
    return await completeMediaUpload(campaignId, upload.id);
  } catch (error) {
    // Best effort: an upload left open expires by itself; the original failure is what counts.
    await abortMediaUpload(campaignId, upload.id).catch((abortError: unknown) => {
      logger.warn("media.uploadAbortFailed", { error: abortError });
    });
    throw error;
  }
}
