import { useQueryClient } from "@tanstack/vue-query";
import { type Ref, ref } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { logger } from "@/core/log";
import { attachMedia, detachMedia, updateAssetMedia } from "@/modules/media/api";
import { uploadMediaFile } from "@/modules/media/upload";

import type { AudioTrack, LibraryFile } from "./api";

/** The longest track title the API takes (an assignment's `title`). */
export const TRACK_TITLE_MAX = 160;
/** The longest artist the API takes (an assignment's `caption`). */
export const TRACK_ARTIST_MAX = 5000;

/** Waits this long for the browser to read a file's playing time before uploading without it. */
const DURATION_TIMEOUT_MS = 8000;

/**
 * The playing time the browser reads from an audio file, in whole seconds; null when it can't
 * (an unknown format or a stream without length), then the file is uploaded without one.
 */
function durationOf(file: Blob): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const done = (seconds: number | null) => {
      clearTimeout(timer);
      audio.removeAttribute("src");
      URL.revokeObjectURL(url);
      resolve(seconds);
    };
    // A file the browser can't read must not hold the upload up.
    const timer = setTimeout(() => done(null), DURATION_TIMEOUT_MS);
    audio.preload = "metadata";
    audio.onloadedmetadata = () => done(Number.isFinite(audio.duration) ? Math.round(audio.duration) : null);
    audio.onerror = () => done(null);
    audio.src = url;
  });
}

/** A track's title from its file name: without the ending, cut to what the API takes. */
export function titleOfFileName(name: string): string {
  const title = name.replace(/\.[^.]+$/, "").trim() || name.trim();
  return title.slice(0, TRACK_TITLE_MAX);
}

/** The new playing order after moving the track at `index` by `delta`; the same order when it can't move. */
export function movedOrder<T>(items: readonly T[], index: number, delta: number): T[] {
  const target = index + delta;
  const next = [...items];
  if (target < 0 || target >= items.length || index < 0 || index >= items.length) return next;
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved as T);
  return next;
}

export type UploadState = { name: string; index: number; count: number; percent: number };
/** A file that could not be uploaded or attached, with what went wrong. */
export type TrackFailure = { name: string; error: unknown };

/**
 * Changes of the tracks of one playlist or sound, each saved at once (like a cover picture): files
 * uploaded with the playing time the browser read and attached as `TRACK`, files from the library
 * attached, titles and artists changed, the order moved, tracks taken off (the file stays in the
 * library). Every change reloads the campaign's audio queries.
 */
export function useTrackActions(campaignId: Ref<string | null>, assetId: () => string | null) {
  const queryClient = useQueryClient();
  const uploading = ref<UploadState | null>(null);
  const busy = ref(false);

  async function reload(): Promise<void> {
    if (campaignId.value) await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value, "audio") });
  }

  async function run<T>(work: (campaign: string, asset: string) => Promise<T>): Promise<T | null> {
    const campaign = campaignId.value;
    const asset = assetId();
    if (!campaign || !asset) return null;
    busy.value = true;
    try {
      return await work(campaign, asset);
    } finally {
      busy.value = false;
      await reload();
    }
  }

  /**
   * Uploads and attaches files one after the other from `firstOrder` on; a failed file doesn't stop
   * the others and is returned. `primary` makes the (only) file the one a sound plays.
   */
  async function upload(files: readonly File[], options: { firstOrder: number; primary?: boolean }): Promise<TrackFailure[]> {
    const failures: TrackFailure[] = [];
    await run(async (campaign, asset) => {
      let order = options.firstOrder;
      for (const [index, file] of files.entries()) {
        uploading.value = { name: file.name, index, count: files.length, percent: 0 };
        try {
          const seconds = await durationOf(file);
          const media = await uploadMediaFile(
            campaign,
            file,
            (sent, total) => {
              uploading.value = { name: file.name, index, count: files.length, percent: total ? Math.round((sent / total) * 100) : 100 };
            },
            seconds === null ? {} : { durationSeconds: seconds },
          );
          await attachMedia(campaign, asset, {
            mediaId: media.id,
            role: "TRACK",
            title: titleOfFileName(file.name),
            displayOrder: order,
            isPrimary: options.primary ?? false,
          });
          order += 1;
        } catch (error) {
          failures.push({ name: file.name, error });
        }
      }
    }).finally(() => {
      uploading.value = null;
    });
    return failures;
  }

  /** Attaches files of the library in the order given; failures are returned like an upload's. */
  async function attach(files: readonly LibraryFile[], options: { firstOrder: number; primary?: boolean }): Promise<TrackFailure[]> {
    const failures: TrackFailure[] = [];
    await run(async (campaign, asset) => {
      let order = options.firstOrder;
      for (const file of files) {
        try {
          await attachMedia(campaign, asset, {
            mediaId: file.id,
            role: "TRACK",
            ...(file.title ? {} : { title: titleOfFileName(file.originalName) }),
            displayOrder: order,
            isPrimary: options.primary ?? false,
          });
          order += 1;
        } catch (error) {
          failures.push({ name: file.title ?? file.originalName, error });
        }
      }
    });
    return failures;
  }

  /** A track's own title and artist (empty = none). Throws what the API refused (412 included). */
  async function rename(track: AudioTrack, values: { title: string; artist: string }): Promise<void> {
    await run((campaign, asset) =>
      updateAssetMedia(campaign, asset, track.assignmentId, {
        title: values.title.trim() || null,
        caption: values.artist.trim() || null,
        expectedVersion: track.version,
      }),
    );
  }

  /** Moves a track up or down: every track whose place changes is saved with its new order. */
  async function move(tracks: readonly AudioTrack[], index: number, delta: number): Promise<void> {
    const order = movedOrder(tracks, index, delta);
    await run(async (campaign, asset) => {
      for (const [place, track] of order.entries()) {
        if (track.displayOrder === place) continue;
        await updateAssetMedia(campaign, asset, track.assignmentId, { displayOrder: place, expectedVersion: track.version });
      }
    });
  }

  /** Takes the track off; the file stays in the campaign's library. */
  async function remove(track: AudioTrack): Promise<void> {
    await run((campaign, asset) => detachMedia(campaign, asset, track.assignmentId));
  }

  /** Takes these tracks off (a sound's old file once its new one is attached). */
  async function removeTracks(tracks: readonly AudioTrack[]): Promise<void> {
    await run(async (campaign, asset) => {
      for (const track of tracks) {
        await detachMedia(campaign, asset, track.assignmentId).catch((error: unknown) => {
          // The new file is attached already and plays; a leftover old one only waits to be removed by hand.
          logger.warn("audio.detachOldTrackFailed", { error });
        });
      }
    });
  }

  return { uploading, busy, reload, upload, attach, rename, move, remove, removeTracks };
}
