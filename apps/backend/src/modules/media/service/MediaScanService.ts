import type { FastifyBaseLogger } from "fastify";

import type { AppDatabase } from "#core/db/pool";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import { type ErrorReporter, getErrorReporter } from "#core/log/errorReporter";
import { reportError } from "#core/log/reportError";
import { type MalwareScanner, ScannerUnavailableError, UnscannedFileReleasedError } from "#core/scanner/index";
import type { StoragePort } from "#core/storage/index";
import type { MediaFileRow, MediaRepository } from "#src/modules/media/domain/repository/MediaRepository";

/** A scan in progress keeps its file this long; a crashed worker's file is picked up afterwards. */
const LEASE_MS = 5 * 60 * 1000;
/** Waits between attempts while the scanner is away; the last one repeats. */
const RETRY_DELAYS_MS = [30_000, 60_000, 2 * 60_000, 5 * 60_000, 10 * 60_000];
/** After this long without the scanner a file is released unscanned (decided 29.11.2026). */
export const RELEASE_UNSCANNED_AFTER_MS = 60 * 60 * 1000;

/**
 * Scans new files for malware in the media worker (`CLAMAV_HOST` set). Clean: the file becomes
 * `READY` (then its variants are made). Infected: `QUARANTINED`, its object deleted, its variants
 * never made. Scanner unreachable: the file waits and is tried again with growing pauses. Released
 * without a complete scan (scanner away for an hour, or file larger than the scanner reads):
 * `media.releasedUnscanned` at level error plus a Sentry issue, so monitoring can alert.
 */
export class MediaScanService {
  constructor(
    private readonly db: AppDatabase,
    private readonly repository: MediaRepository,
    private readonly storage: StoragePort,
    private readonly scanner: MalwareScanner,
    private readonly logger: FastifyBaseLogger,
    private readonly reporter: ErrorReporter = getErrorReporter(),
    /** Told the campaign of a file that became `READY` (realtime `media`). */
    private readonly announce: (campaignId: string | null) => void = () => undefined,
  ) {}

  /** Handles one waiting file; returns false when none is due. */
  async processNext(now: Date = new Date()): Promise<boolean> {
    const file = await this.db.transaction((tx) =>
      this.repository.claimNextScan(tx as unknown as AppDatabase, {
        now,
        leaseUntil: new Date(now.getTime() + LEASE_MS),
      }),
    );

    if (!file) {
      return false;
    }

    try {
      const result = await this.scanner.scan(await this.storage.getStream(file.storageKey));

      if (result.verdict === "INFECTED") {
        await this.quarantine(file, result.signature);
        return true;
      }

      if (result.verdict === "TOO_LARGE") {
        await this.releaseUnscanned(file, "TOO_LARGE", file.scanAttempts);
        return true;
      }

      await this.repository.updateFileScan(this.db, file.id, { status: "READY", scanAfter: null, scannedAt: new Date() });
      logEvent(LOG_EVENTS.media.scanned, { id: file.id, verdict: "CLEAN" }, this.options(file));
      this.announce(file.campaignId);
    } catch (error) {
      if (!(error instanceof ScannerUnavailableError)) {
        // Storage or database trouble: treated like an outage, so the file isn't stuck forever.
        reportError(this.logger, error, "Could not scan a media file", { task: "media.scan", mediaId: file.id });
      }

      await this.defer(file, now);
    }

    return true;
  }

  private async quarantine(file: MediaFileRow, signature: string): Promise<void> {
    const deleted = await this.storage
      .delete(file.storageKey)
      .then(() => true)
      .catch((error: unknown) => {
        // The row says QUARANTINED; `media:cleanup` deletes the object later.
        reportError(this.logger, error, "Could not delete an infected file", { task: "media.scan", mediaId: file.id });
        return false;
      });

    await this.repository.updateFileScan(this.db, file.id, {
      status: "QUARANTINED",
      scanAfter: null,
      objectDeletedAt: deleted ? new Date() : null,
    });
    await this.repository.updateVariantsOfFileFailed(this.db, file.id);
    logEvent(LOG_EVENTS.media.scanned, { id: file.id, verdict: "INFECTED", signature }, {
      ...this.options(file),
      security: true,
    });
  }

  private async defer(file: MediaFileRow, now: Date): Promise<void> {
    const attempts = file.scanAttempts + 1;

    if (now.getTime() - file.createdAt.getTime() >= RELEASE_UNSCANNED_AFTER_MS) {
      await this.releaseUnscanned(file, "SCANNER_UNAVAILABLE", attempts);
      return;
    }

    const delay = RETRY_DELAYS_MS[Math.min(attempts, RETRY_DELAYS_MS.length) - 1]!;

    await this.repository.updateFileScan(this.db, file.id, {
      scanAttempts: attempts,
      scanAfter: new Date(now.getTime() + delay),
    });
    logEvent(LOG_EVENTS.media.scanDeferred, { id: file.id, attempts }, this.options(file));
  }

  private async releaseUnscanned(
    file: MediaFileRow,
    reason: UnscannedFileReleasedError["reason"],
    attempts: number,
  ): Promise<void> {
    await this.repository.updateFileScan(this.db, file.id, { status: "READY", scanAttempts: attempts, scanAfter: null });
    this.announce(file.campaignId);
    logEvent(
      LOG_EVENTS.media.releasedUnscanned,
      { id: file.id, reason, sizeBytes: file.sizeBytes, attempts },
      { ...this.options(file), outcome: "failure" },
    );
    this.reporter.capture(new UnscannedFileReleasedError(reason), {
      task: "media.scan",
      mediaId: file.id,
      campaignId: file.campaignId,
      reason,
    });
  }

  private options(file: MediaFileRow) {
    return { campaignId: file.campaignId, actor: "job" as const, logger: this.logger };
  }
}
