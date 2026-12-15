import { randomUUID } from "node:crypto";
import type { Readable } from "node:stream";

import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError } from "#core/error/http/ConflictError";
import { NotFoundError } from "#core/error/http/NotFoundError";
import type { EventBus } from "#core/events/EventBus";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import { reportErrorInContext } from "#core/log/reportError";
import type { RealtimeBroker } from "#core/realtime/broker";
import { StorageError } from "#core/storage/errors";
import { normalizeFilename } from "#core/storage/filename";
import type { StoragePort } from "#core/storage/port";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { CampaignExportRow } from "#src/modules/import-export/domain/entities/CampaignExportsTable";
import type { CampaignExportsRepository } from "#src/modules/import-export/domain/repository/CampaignExportsRepository";
import {
  CAMPAIGN_EXPORT_REQUESTED_EVENT,
  type CampaignExportRequestedEvent,
} from "#src/modules/import-export/events/CampaignExportRequestedEvent";
import type { CampaignExportBuilder } from "#src/modules/import-export/service/CampaignExportBuilder";
import type { RulesetModuleDependencies } from "#src/modules/ruleset/index";

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long a finished export can be downloaded. */
const EXPORT_KEEP_MS = 7 * DAY_MS;
/** An export the worker hasn't finished after a day won't be finished (worker gone, crashed for good). */
const STALE_AFTER_MS = DAY_MS;
/** Progress reaches the database (and the browsers) at most this often while building. */
const PROGRESS_INTERVAL_MS = 500;

type ExportFile = { stream: Readable; headers: Record<string, string> };

/**
 * Exports of a campaign: asked for in a request, built by the worker from the registered files
 * (`CampaignExports`), downloadable for a week, then deleted by the cleanup task.
 */
export class CampaignExportsService {
  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: CampaignExportsRepository,
    private readonly builder: CampaignExportBuilder,
    private readonly storage: StoragePort,
    private readonly realtime: RealtimeBroker,
    private readonly eventBus: EventBus,
    private readonly campaigns: CampaignsModuleDependencies["service"],
    private readonly rulesets: RulesetModuleDependencies["service"],
    private readonly config: { downloadUrlTtlSeconds: number },
  ) {}

  /**
   * Records the export and the event the worker builds it from, in one transaction. One export
   * of a campaign at a time: another one under way is 409 `exportRunning`.
   */
  async request(input: { campaignId: string; actorId: string; includeMedia: boolean; now: Date }): Promise<CampaignExportRow> {
    const campaign = await this.campaigns.findMembershipCampaign(this.db, input.campaignId);

    if (!campaign) throw new NotFoundError("Campaign not found");

    const row = await this.transactionManager.inTransaction(async (tx) => {
      // Waits for another request of the same campaign, so only one export starts.
      await this.campaigns.lockCampaign(tx, input.campaignId);

      if (await this.repository.findUnfinished(tx, input.campaignId)) {
        throw new ConflictError("An export of this campaign is under way", { reason: "exportRunning" });
      }

      const created = await this.repository.create(tx, {
        campaignId: input.campaignId,
        requestedBy: input.actorId,
        includeMedia: input.includeMedia,
        fileName: exportFileName(this.campaigns.slugify(campaign.name), input.now),
        createdAt: input.now,
      });
      const event: CampaignExportRequestedEvent = {
        id: randomUUID(),
        name: CAMPAIGN_EXPORT_REQUESTED_EVENT,
        occurredAt: input.now,
        campaignId: input.campaignId,
        actorId: input.actorId,
        payload: { exportId: created.id },
      };

      await this.eventBus.record(tx, [event]);
      return created;
    });

    logEvent(
      LOG_EVENTS.campaignExport.requested,
      { id: row.id, includeMedia: row.includeMedia },
      { campaignId: input.campaignId },
    );
    this.announce(row);
    return row;
  }

  /** What an export would hold now (records per file, media files and their size). */
  preview(campaignId: string, actorId: string) {
    return this.builder.preview({ db: this.db, campaignId, actorId, includeMedia: true });
  }

  /**
   * Deletes an export and its file before its week is over. One under way can't be deleted
   * (409 `exportRunning`): the worker would write a file nobody cleans up.
   */
  async remove(campaignId: string, exportId: string, now: Date): Promise<void> {
    const row = await this.require(campaignId, exportId, now);

    if (row.status === "PENDING" || row.status === "RUNNING") {
      throw new ConflictError("The export is under way", { reason: "exportRunning" });
    }
    await this.repository.delete(this.db, [row.id]);
    if (row.storageKey) await this.removeObject(row.storageKey, campaignId);
    logEvent(LOG_EVENTS.campaignExport.deleted, { ids: [row.id] }, { campaignId });
    this.announce(row);
  }

  list(campaignId: string, now: Date): Promise<CampaignExportRow[]> {
    return this.repository.list(this.db, campaignId, now);
  }

  async require(campaignId: string, exportId: string, now: Date): Promise<CampaignExportRow> {
    const row = await this.repository.findById(this.db, campaignId, exportId);

    if (!row || isExpired(row, now)) throw new NotFoundError("Export not found");
    return row;
  }

  /** A signed link to the file, or null where storage hands out none (then `file` streams it). */
  async link(campaignId: string, exportId: string, now: Date): Promise<{ url: string | null; expiresInSeconds: number | null }> {
    const row = await this.requireReady(campaignId, exportId, now);

    if (!this.storage.supportsDirectDownload) return { url: null, expiresInSeconds: null };

    const ttl = this.config.downloadUrlTtlSeconds;
    const url = await this.storage.createDownloadUrl(row.storageKey as string, ttl, {
      contentType: "application/zip",
      contentDisposition: attachmentOf(row.fileName),
    });

    return { url, expiresInSeconds: ttl };
  }

  /** The file through the API, for storage without signed links (local development). */
  async file(campaignId: string, exportId: string, now: Date): Promise<ExportFile> {
    const row = await this.requireReady(campaignId, exportId, now);
    const stream = await this.storage.getStream(row.storageKey as string);
    const headers: Record<string, string> = {
      "content-type": "application/zip",
      "content-disposition": attachmentOf(row.fileName),
      "x-content-type-options": "nosniff",
    };

    if (row.sizeBytes !== null) headers["content-length"] = String(row.sizeBytes);
    return { stream, headers };
  }

  /**
   * Builds an export (the worker, from the requested event). Runs again after a crash (the job is
   * repeated), but not for an export that is finished or failed. A failure is the export's state,
   * shown to the game master, who can ask again; it is reported, not thrown, so no retry repeats it.
   */
  async build(exportId: string): Promise<void> {
    const started = await this.transactionManager.inTransaction(async (tx) => {
      const row = await this.repository.findForBuild(tx, exportId);

      if (!row || row.status === "READY" || row.status === "FAILED") return null;
      return this.repository.update(tx, row.id, { status: "RUNNING", startedAt: new Date(), progressDone: 0 });
    });

    if (!started) return;

    const startedAt = Date.now();
    const key = `exports/${started.campaignId}/${started.id}.zip`;
    const progress = this.progressWriter(started);

    try {
      const campaign = await this.describeCampaign(started.campaignId);
      const built = await this.builder.build(
        {
          db: this.db,
          campaignId: started.campaignId,
          actorId: started.requestedBy ?? "",
          includeMedia: started.includeMedia,
        },
        { key, campaign, exportedAt: new Date() },
        progress.report,
      );

      await progress.flush();
      const finishedAt = new Date();

      const ready = await this.repository.update(this.db, started.id, {
        status: "READY",
        storageKey: key,
        sizeBytes: built.sizeBytes,
        counts: built.counts,
        progressDone: progress.total(),
        progressTotal: progress.total(),
        finishedAt,
        expiresAt: new Date(finishedAt.getTime() + EXPORT_KEEP_MS),
      });

      // The campaign was deleted while the file was written: nobody will fetch or clean it up.
      if (!ready) {
        await this.removeObject(key, started.campaignId);
        return;
      }
      logEvent(
        LOG_EVENTS.campaignExport.completed,
        {
          id: started.id,
          files: built.files,
          records: built.records,
          mediaFiles: built.mediaFiles,
          sizeBytes: built.sizeBytes,
          durationMs: Date.now() - startedAt,
        },
        { campaignId: started.campaignId },
      );
    } catch (error) {
      await progress.flush();
      const failure = error instanceof StorageError ? "storage" : "unexpected";

      await this.removeObject(key, started.campaignId);
      await this.repository.update(this.db, started.id, { status: "FAILED", failure, finishedAt: new Date() });
      logEvent(LOG_EVENTS.campaignExport.failed, { id: started.id, failure }, { campaignId: started.campaignId });
      reportErrorInContext(error, "Building a campaign export failed", {
        task: "import-export.export",
        campaignId: started.campaignId,
      });
    }

    this.announce(started);
  }

  /**
   * Deletes files past their week and failed exports older than a week; exports the worker never
   * finished fail as `stale` first (their files go with the next run a week later).
   */
  async cleanup(now: Date): Promise<void> {
    const due = await this.repository.listDue(this.db, {
      now,
      failedBefore: new Date(now.getTime() - EXPORT_KEEP_MS),
      staleBefore: new Date(now.getTime() - STALE_AFTER_MS),
    });

    for (const row of due.stale) {
      await this.repository.update(this.db, row.id, { status: "FAILED", failure: "stale", finishedAt: now });
      logEvent(LOG_EVENTS.campaignExport.failed, { id: row.id, failure: "stale" }, { campaignId: row.campaignId });
      this.announce(row);
    }

    if (due.expired.length === 0) return;

    for (const row of due.expired) {
      await this.removeObject(`exports/${row.campaignId}/${row.id}.zip`, row.campaignId);
    }
    await this.repository.delete(
      this.db,
      due.expired.map((row) => row.id),
    );
    logEvent(LOG_EVENTS.campaignExport.deleted, { ids: due.expired.map((row) => row.id) });
    for (const row of due.expired) this.announce(row);
  }

  private async requireReady(campaignId: string, exportId: string, now: Date): Promise<CampaignExportRow> {
    const row = await this.require(campaignId, exportId, now);

    if (row.status !== "READY" || !row.storageKey) {
      throw new ConflictError("The export isn't ready", { reason: "exportNotReady" });
    }
    return row;
  }

  private async describeCampaign(campaignId: string) {
    const campaign = await this.campaigns.findExportedCampaign(this.db, campaignId);

    if (!campaign) throw new NotFoundError("Campaign not found");

    const { ruleset } = await this.rulesets.loadAggregate(this.db, campaign.rulesetId);

    return {
      name: campaign.name,
      description: campaign.description,
      ruleset: { code: ruleset.code, editionYear: ruleset.editionYear },
    };
  }

  /** Progress is written at most every half second and once more at the end; each write tells the browsers. */
  private progressWriter(row: CampaignExportRow) {
    let latest = { done: 0, total: 0 };
    let written = 0;
    let pending: Promise<void> = Promise.resolve();
    const write = () => {
      written = Date.now();
      const { done, total } = latest;

      pending = pending
        .then(async () => {
          await this.repository.update(this.db, row.id, { progressDone: Math.min(done, total), progressTotal: total });
          this.announce(row);
        })
        .catch((error: unknown) => {
          // Progress is a hint; the build goes on and its end writes the final state.
          reportErrorInContext(error, "Could not note the progress of a campaign export", {
            task: "import-export.export",
            campaignId: row.campaignId,
          });
        });
    };

    return {
      report: (done: number, total: number) => {
        latest = { done, total };
        if (Date.now() - written >= PROGRESS_INTERVAL_MS) write();
      },
      flush: () => pending,
      total: () => latest.total,
    };
  }

  private async removeObject(key: string, campaignId: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch (error) {
      // A file left behind costs space only; the next cleanup of the same export tries again.
      reportErrorInContext(error, "Could not delete the file of a campaign export", {
        task: "import-export.cleanup",
        campaignId,
      });
    }
  }

  /**
   * Tells the campaign's game masters and editors, and the account that asked for the export
   * wherever it is in the app (its "ready" note shows on any page, not only the campaign's).
   */
  private announce(row: Pick<CampaignExportRow, "campaignId" | "requestedBy">): void {
    const message = { resource: "exports", campaignId: row.campaignId } as const;
    this.realtime.invalidate({ kind: "campaignEditors", campaignId: row.campaignId }, message);
    if (row.requestedBy) this.realtime.invalidate({ kind: "user", userId: row.requestedBy }, message);
  }
}

function isExpired(row: CampaignExportRow, now: Date): boolean {
  return row.status === "READY" && row.expiresAt !== null && row.expiresAt <= now;
}

/** `<campaign>-<date>.zip`, e.g. `die-schatten-von-elaria-2026-12-14.zip`. */
function exportFileName(slug: string, now: Date): string {
  return `${slug || "kampagne"}-${now.toISOString().slice(0, 10)}.zip`;
}

function attachmentOf(fileName: string): string {
  return `attachment; filename="${normalizeFilename(fileName, "export.zip")}"`;
}
