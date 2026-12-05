import type { Entitlements } from "#core/entitlements/index";

type MediaCategory = "image" | "document" | "audio" | "video" | "text";

/** The media part of the entitlements (values come from `#core/entitlements`, per plan). */
export type MediaLimits = {
  /** Largest single file per category. */
  maxFileBytes: Record<MediaCategory, number>;
  /** Per campaign: its files, including uploads still running. Generated variants don't count. */
  totalBytes: number;
  /**
   * Per owner: the files of every campaign the campaign's owner owns, archived ones included, so
   * creating, filling and archiving campaigns doesn't get around `totalBytes`.
   */
  accountTotalBytes: number;
};

export function mediaLimitsOf(entitlements: Entitlements): MediaLimits {
  return {
    maxFileBytes: {
      image: entitlements["media.fileBytes.image"],
      document: entitlements["media.fileBytes.document"],
      audio: entitlements["media.fileBytes.audio"],
      video: entitlements["media.fileBytes.video"],
      text: entitlements["media.fileBytes.text"],
    },
    totalBytes: entitlements["media.campaignBytes"],
    accountTotalBytes: entitlements["media.accountBytes"],
  };
}

/** Anything else that gets allowed by configuration falls under the smallest limit. */
export function toMediaCategory(mimeType: string): MediaCategory {
  if (mimeType.startsWith("image/")) {
    return "image";
  }

  if (mimeType.startsWith("audio/")) {
    return "audio";
  }

  if (mimeType.startsWith("video/")) {
    return "video";
  }

  return mimeType === "application/pdf" ? "document" : "text";
}
