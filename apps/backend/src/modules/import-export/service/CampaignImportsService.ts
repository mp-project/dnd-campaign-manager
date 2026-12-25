import { randomUUID } from "node:crypto";
import type { Readable } from "node:stream";

import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "#core/error/http/index";
import { isSysAdminRole } from "#core/permissions/roles";
import type { EventBus } from "#core/events/EventBus";
import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import { reportErrorInContext } from "#core/log/reportError";
import type { RealtimeBroker } from "#core/realtime/broker";
import { StorageError } from "#core/storage/errors";
import type { StoragePort } from "#core/storage/port";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { DatasetSummary, ImportOptions, ImportPreview, ImportResult } from "#src/modules/import-export/domain/CampaignImport";
import { type HeldLock, lockForKey } from "#core/db/advisoryLock";
import { CreateCampaignSchema } from "#src/modules/campaigns/domain/dto/CreateCampaignDto";
import { EXAMPLE_ADVENTURE } from "#src/modules/import-export/imports/exampleAdventure";
import {
  CAMPAIGN_IMPORT_TYPE,
  type CampaignImportRow,
  DATASET_IMPORT_TYPE,
  MIXED_IMPORT_TYPE,
  OFFICIAL_IMPORT_TYPE,
  isOfficialPackage,
  PACKAGE_IMPORT_TYPE,
  type QueuedPackageImport,
  UPDATE_IMPORT_TYPE,
} from "#src/modules/import-export/domain/entities/CampaignImportsTable";
import type { CampaignImportsRepository } from "#src/modules/import-export/domain/repository/CampaignImportsRepository";
import {
  CAMPAIGN_IMPORT_CONFIRMED_EVENT,
  CAMPAIGN_IMPORT_RESUMED_EVENT,
  CAMPAIGN_IMPORT_UPLOADED_EVENT,
  type CampaignImportConfirmedEvent,
  type CampaignImportResumedEvent,
  type CampaignImportUploadedEvent,
} from "#src/modules/import-export/events/CampaignImportEvents";
import type { ImportJournal } from "#src/modules/import-export/imports/CampaignImportRunner";
import { loadImportJournal } from "#src/modules/import-export/service/CampaignImportJournal";
import type { CampaignImportRunner } from "#src/modules/import-export/imports/CampaignImportRunner";
import type { CampaignImports } from "#src/modules/import-export/imports/CampaignImports";
import {
  IMPORT_FORMAT,
  IMPORT_FORMAT_VERSION,
  type ImportArchive,
  ImportFileError,
  openImportArchive,
} from "#src/modules/import-export/imports/ImportArchive";
import type { ContentUpdatesService } from "#src/modules/import-export/service/ContentUpdatesService";
import { type DatasetImportService, datasetSummaryOf } from "#src/modules/import-export/service/DatasetImportService";
import { narrowOfficial, type OfficialSelection } from "#src/modules/import-export/imports/contentClosure";
import { PACKAGE_CONTENT_FILES, PACKAGE_PART_FILES } from "#src/modules/import-export/service/PackageSnapshots";
import type { UsersModuleDependencies } from "#src/modules/users/index";

/** S3 needs at least 5 MiB per part except the last; the same size as media uploads. */
const PART_SIZE_BYTES = 8 * 1024 * 1024;
const DAY_MS = 24 * 60 * 60 * 1000;
/** An upload or an undecided preview is dropped after a day, a finished import kept a week. */
const OPEN_KEEP_MS = DAY_MS;
const DONE_KEEP_MS = 7 * DAY_MS;
const PROGRESS_INTERVAL_MS = 2000;
/** How often a writing worker renews its sign of life. */
const HEARTBEAT_MS = 30_000;
/** A write without a sign of life this long was cut off and wasn't taken up again (the job is gone). */
const SILENT_MS = 10 * 60 * 1000;
/** The first run and two that go on after it was cut off; the next one pauses the import. */
const MAX_WRITE_RUNS = 3;
/** A paused import waits this long for the person to go on, then it is ended as `stale`. */
const PAUSED_KEEP_MS = 7 * DAY_MS;

/** A ZIP of a whole campaign with its media; a JSON file is a template filled in by hand. */
const IMPORT_FILE_TYPES = {
  "application/zip": { extension: "zip", maxBytes: 4 * 1024 * 1024 * 1024 },
  "application/json": { extension: "json", maxBytes: 32 * 1024 * 1024 },
} as const;

type ImportMimeType = keyof typeof IMPORT_FILE_TYPES;

function isImportMimeType(value: string): value is ImportMimeType {
  return Object.hasOwn(IMPORT_FILE_TYPES, value);
}

/**
 * Imports of one kind of content into a campaign: the file arrives in parts like a media upload,
 * the worker checks it (preview per entry), the person decides, the worker writes. One import per
 * campaign at a time; every step tells the campaign's game masters and editors (realtime `imports`).
 */
export class CampaignImportsService {
  constructor(
    private readonly db: AppDatabase,
    private readonly transactionManager: TransactionManager,
    private readonly repository: CampaignImportsRepository,
    private readonly storage: StoragePort,
    private readonly realtime: RealtimeBroker,
    private readonly eventBus: EventBus,
    private readonly campaigns: CampaignsModuleDependencies["service"],
    private readonly users: UsersModuleDependencies["service"],
    private readonly imports: CampaignImports,
    private readonly runner: CampaignImportRunner,
    private readonly lifecycle: Pick<CampaignsModuleDependencies, "create" | "discard">,
    /** Whether a data file is one an export writes (read lazily: modules register after this one). */
    private readonly isDataFile: (name: string) => boolean,
    /**
     * For an import into a library: the rulesets its new rule content names (the file's ruleset when
     * the app has it, else the library's); undefined for a campaign.
     */
    private readonly libraryRulesets: (
      db: AppDatabase,
      campaignId: string,
      ruleset: { code: string; editionYear: number } | null,
    ) => Promise<string[] | undefined>,
    /**
     * The official package of a ruleset as it is now, as an import reads it, and how many entries it
     * has: from its workbench, else the global rule content fitting it (`campaignId`: for whom).
     */
    private readonly officialPackage: {
      archive: (db: AppDatabase, rulesetId: string, campaignId: string, only: OfficialSelection) => Promise<ImportArchive>;
      count: (db: AppDatabase, rulesetId: string, campaignId: string) => Promise<number>;
      /** One kind of it by name, with whether the campaign holds a copy of each already. */
      entries: (
        db: AppDatabase,
        rulesetId: string,
        campaignId: string,
        kind: string,
      ) => Promise<{ assetId: string; name: string; summary: string | null; held: boolean }[]>;
    },
    private readonly updates: ContentUpdatesService,
    private readonly datasets: DatasetImportService,
    /** A lock on a connection of its own while an import is written: free means nobody writes it. */
    private readonly holdLock: (key: string) => Promise<HeldLock | null>,
  ) {}

  /**
   * Hands the official package of a new campaign to the worker, in the action creating it: the
   * campaign is read-only (`IMPORTING`) until its copy of the global rule content is there. The
   * newest release of the ruleset's package is taken, without any the content as it is now. A
   * ruleset without official content, or a campaign created without it, gets nothing.
   */
  async startOfficialPackage(
    tx: AppDatabase,
    created: { campaignId: string; campaignName: string; rulesetId: string; actorId: string; officialContent: boolean; occurredAt: Date },
  ): Promise<void> {
    if (!created.officialContent) return;
    const release = await this.updates.latestRelease(tx, created.rulesetId);
    const total = release
      ? Object.values(release.counts ?? {}).reduce((sum, count) => sum + count, 0)
      : await this.officialPackage.count(tx, created.rulesetId, created.campaignId);

    if (total === 0) return;
    const row = await this.repository.create(tx, {
      campaignId: created.campaignId,
      requestedBy: created.actorId,
      contentType: OFFICIAL_IMPORT_TYPE,
      fileName: OFFICIAL_IMPORT_TYPE,
      mimeType: release ? "application/zip" : "application/json",
      sizeBytes: Math.max(1, release?.sizeBytes ?? 1),
      partSizeBytes: 1,
      storageKey: release?.storageKey ?? "",
      officialReleaseId: release?.id ?? null,
      status: "APPLYING",
      preview: { entries: [], mediaFiles: 0, mediaBytes: 0 },
      options: { strategy: "SKIP", actions: {}, campaign: { name: created.campaignName, rulesetId: created.rulesetId } },
      progressTotal: total,
      startedAt: created.occurredAt,
      expiresAt: new Date(created.occurredAt.getTime() + OPEN_KEEP_MS),
    });
    const event: CampaignImportConfirmedEvent = {
      id: randomUUID(),
      name: CAMPAIGN_IMPORT_CONFIRMED_EVENT,
      occurredAt: created.occurredAt,
      campaignId: created.campaignId,
      actorId: created.actorId,
      payload: { importId: row.id },
    };

    await this.eventBus.record(tx, [event]);
  }

  /**
   * Hands marketplace package versions chosen with a new campaign to the worker, in the action
   * creating it: after the import under way (the official package), else at once, one after another;
   * each is checked and then written without asking (nothing doubled), and the campaign stays
   * read-only `IMPORTING` until the last is done.
   */
  async queuePackageImports(
    tx: AppDatabase,
    input: { campaignId: string; actorId: string; items: readonly QueuedPackageImport[]; now: Date },
  ): Promise<void> {
    const [first, ...rest] = input.items;

    if (!first) return;
    const running = await this.repository.findOpen(tx, input.campaignId, input.now);

    if (running) {
      await this.repository.update(tx, running.id, { followUps: [...running.followUps, ...input.items] });
      return;
    }
    await this.startQueued(tx, { campaignId: input.campaignId, actorId: input.actorId, item: first, rest, now: input.now });
  }

  /** Starts the next queued package import of a campaign, carrying the rest of the queue along. */
  private async startQueued(
    tx: AppDatabase,
    input: { campaignId: string; actorId: string; item: QueuedPackageImport; rest: readonly QueuedPackageImport[]; now: Date },
  ): Promise<CampaignImportRow> {
    const created = await this.repository.create(tx, {
      campaignId: input.campaignId,
      requestedBy: input.actorId,
      contentType: PACKAGE_IMPORT_TYPE,
      fileName: input.item.fileName.slice(0, 255) || "package",
      mimeType: "application/zip",
      sizeBytes: Math.max(1, input.item.sizeBytes),
      partSizeBytes: PART_SIZE_BYTES,
      storageKey: input.item.storageKey,
      packageId: input.item.packageId,
      packageVersionId: input.item.packageVersionId,
      autoConfirm: true,
      followUps: [...input.rest],
      status: "CHECKING",
      createdAt: input.now,
      startedAt: input.now,
      expiresAt: new Date(input.now.getTime() + OPEN_KEEP_MS),
    });
    const event: CampaignImportUploadedEvent = {
      id: randomUUID(),
      name: CAMPAIGN_IMPORT_UPLOADED_EVENT,
      occurredAt: input.now,
      campaignId: input.campaignId,
      actorId: input.actorId,
      payload: { importId: created.id },
    };

    await this.eventBus.record(tx, [event]);
    return created;
  }

  /**
   * Once an import of a campaign ended (done or failed), the next package queued behind it starts,
   * in the same transaction, so the campaign never leaves `IMPORTING` in between.
   */
  private async startFollowUp(tx: AppDatabase, ended: CampaignImportRow, now: Date): Promise<void> {
    const [next, ...rest] = ended.followUps;

    if (!next || !ended.campaignId || !ended.requestedBy) return;
    await this.startQueued(tx, { campaignId: ended.campaignId, actorId: ended.requestedBy, item: next, rest, now });
  }

  /**
   * Checks and writes run one at a time in this process: each holds its file's data parsed in
   * memory, and two at once could take the worker's memory. The others wait their turn.
   */
  private turn: Promise<unknown> = Promise.resolve();

  private oneAtATime(work: () => Promise<void>): Promise<void> {
    const run = this.turn.then(work, work);

    this.turn = run.catch(() => undefined);
    return run;
  }

  /** Of these campaigns, those an import is still building (read-only `IMPORTING`). */
  building(campaignIds: readonly string[]): Promise<ReadonlySet<string>> {
    return this.repository.listBuilding(this.db, campaignIds);
  }

  /** The kinds of content an import can bring. */
  contentTypes(): { contentType: string; assetType: string }[] {
    return this.imports.ownTypes().map((definition) => ({ contentType: definition.file, assetType: definition.assetType }));
  }

  /**
   * The template of a kind: the file format with the kind's entries of the example adventure (they
   * may name entries of other kinds, which a file of its own doesn't hold); `content` the whole adventure.
   */
  template(contentType: string) {
    if (contentType === MIXED_IMPORT_TYPE) return { format: IMPORT_FORMAT, formatVersion: IMPORT_FORMAT_VERSION, files: EXAMPLE_ADVENTURE.files };
    const definition = this.imports.find(contentType);

    if (!definition || definition.campaignOnly) throw new NotFoundError("No such kind of content");
    const records = EXAMPLE_ADVENTURE.files[definition.file] ?? [definition.example];

    return { format: IMPORT_FORMAT, formatVersion: IMPORT_FORMAT_VERSION, files: { [definition.file]: records } };
  }

  /**
   * Announces an import: kind, file and size; answers how to send the parts. Without a campaign it
   * is an import of a whole campaign (an export's ZIP), one per account at a time.
   */
  async create(input: {
    campaignId: string | null;
    actorId: string;
    contentType: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    now: Date;
  }): Promise<CampaignImportRow> {
    const wholeCampaign = input.campaignId === null;

    const known =
      input.contentType === MIXED_IMPORT_TYPE ||
      input.contentType === DATASET_IMPORT_TYPE ||
      (this.imports.find(input.contentType) && !this.imports.find(input.contentType)?.campaignOnly);

    if (wholeCampaign ? input.contentType !== CAMPAIGN_IMPORT_TYPE : !known) {
      throw new ValidationError("No such kind of content", { reason: "contentType" });
    }
    const mimeType = input.mimeType === "application/x-zip-compressed" ? "application/zip" : input.mimeType;

    if (!isImportMimeType(mimeType) || (wholeCampaign && mimeType !== "application/zip")) {
      throw new ValidationError("Only ZIP and JSON files can be imported", { reason: "fileType" });
    }
    if (input.sizeBytes > IMPORT_FILE_TYPES[mimeType].maxBytes) {
      throw new StorageError("MAX_UPLOAD_SIZE_EXCEEDED", "The file is too large to import", {
        statusCode: 413,
        details: { maxBytes: IMPORT_FILE_TYPES[mimeType].maxBytes },
      });
    }

    const id = randomUUID();
    const key = `imports/${input.campaignId ?? `accounts/${input.actorId}`}/${id}.${IMPORT_FILE_TYPES[mimeType].extension}`;
    const uploadId = await this.storage.createMultipartUpload(key, mimeType);

    try {
      const row = await this.transactionManager.inTransaction(async (tx) => {
        if (input.campaignId) {
          await this.campaigns.lockCampaign(tx, input.campaignId);
          if (await this.repository.findOpen(tx, input.campaignId, input.now)) {
            throw new ConflictError("An import of this campaign is under way", { reason: "importRunning" });
          }
        } else {
          await lockForKey(tx, `campaign-imports:${input.actorId}`);
          if (await this.repository.findOpenCampaignImport(tx, input.actorId, input.now)) {
            throw new ConflictError("An import of a campaign is under way", { reason: "importRunning" });
          }
        }

        return this.repository.create(tx, {
          id,
          campaignId: input.campaignId,
          requestedBy: input.actorId,
          contentType: input.contentType,
          fileName: input.fileName.slice(0, 255) || "import",
          mimeType,
          sizeBytes: input.sizeBytes,
          partSizeBytes: PART_SIZE_BYTES,
          storageKey: key,
          storageUploadId: uploadId,
          createdAt: input.now,
          expiresAt: new Date(input.now.getTime() + OPEN_KEEP_MS),
        });
      });

      logEvent(
        LOG_EVENTS.campaignImport.requested,
        { id: row.id, contentType: row.contentType, sizeBytes: row.sizeBytes },
        { campaignId: input.campaignId },
      );
      this.announce(row);
      return row;
    } catch (error) {
      await this.storage
        .abortMultipartUpload(key, uploadId)
        .catch((cleanupError: unknown) =>
          reportErrorInContext(cleanupError, "Could not abort the upload of an import", { task: "import-export.import" }),
        );
      throw error;
    }
  }

  list(campaignId: string): Promise<CampaignImportRow[]> {
    return this.repository.list(this.db, campaignId);
  }

  /** The account's imports of whole campaigns. */
  listOwnCampaignImports(actorId: string): Promise<CampaignImportRow[]> {
    return this.repository.listCampaignImports(this.db, actorId);
  }

  /** One of the account's imports of a whole campaign (others' are 404). */
  async requireOwnCampaignImport(actorId: string, importId: string, now: Date): Promise<CampaignImportRow> {
    const row = await this.repository.findOwnCampaignImport(this.db, actorId, importId);

    if (!row || row.expiresAt <= now) throw new NotFoundError("Import not found");
    return row;
  }

  async require(campaignId: string, importId: string, now: Date): Promise<CampaignImportRow> {
    const row = await this.repository.findById(this.db, campaignId, importId);

    if (!row || row.expiresAt <= now) throw new NotFoundError("Import not found");
    return row;
  }

  /** The parts that arrived, so a client that lost its connection sends only the rest. */
  async uploadedParts(row: CampaignImportRow): Promise<number[] | null> {
    if (row.status !== "UPLOADING" || !row.storageUploadId) return null;

    return (await this.storage.listParts(row.storageKey, row.storageUploadId)).map((part) => part.partNumber);
  }

  async uploadPart(row: CampaignImportRow, partNumber: number, contentLength: number | null, stream: Readable) {
    if (row.status !== "UPLOADING" || !row.storageUploadId) {
      throw new ConflictError("The file of this import is complete", { reason: "importNotUploading" });
    }
    const partCount = Math.ceil(row.sizeBytes / row.partSizeBytes);

    if (partNumber > partCount) throw new ValidationError("This import has no such part", { partCount });

    const expected = partNumber < partCount ? row.partSizeBytes : row.sizeBytes - row.partSizeBytes * (partCount - 1);

    if (contentLength !== expected) throw new ValidationError("The part has the wrong size", { expectedBytes: expected });

    const part = await this.storage.uploadPart({
      key: row.storageKey,
      uploadId: row.storageUploadId,
      partNumber,
      stream,
      contentLength,
    });

    return { partNumber, sizeBytes: part.sizeBytes };
  }

  /** Joins the parts; the worker checks the file next (`CheckCampaignImportHandler`). */
  async completeUpload(row: CampaignImportRow, actorId: string, now: Date): Promise<CampaignImportRow> {
    if (row.status !== "UPLOADING" || !row.storageUploadId) {
      throw new ConflictError("The file of this import is complete", { reason: "importNotUploading" });
    }
    const partCount = Math.ceil(row.sizeBytes / row.partSizeBytes);
    const parts = await this.storage.listParts(row.storageKey, row.storageUploadId);
    const missingParts = Array.from({ length: partCount }, (_, index) => index + 1).filter(
      (number) => !parts.some((part) => part.partNumber === number),
    );

    if (missingParts.length > 0) throw new ConflictError("Parts of the file are missing", { missingParts });
    await this.storage.completeMultipartUpload(
      row.storageKey,
      row.storageUploadId,
      parts.sort((first, second) => first.partNumber - second.partNumber),
    );

    const updated = await this.transactionManager.inTransaction(async (tx) => {
      const changed = await this.repository.updateFrom(tx, row.id, ["UPLOADING"], {
        status: "CHECKING",
        storageUploadId: null,
        startedAt: now,
      });

      if (!changed) throw new ConflictError("The file of this import is complete", { reason: "importNotUploading" });
      const event: CampaignImportUploadedEvent = {
        id: randomUUID(),
        name: CAMPAIGN_IMPORT_UPLOADED_EVENT,
        occurredAt: now,
        campaignId: row.campaignId,
        actorId,
        payload: { importId: row.id },
      };

      await this.eventBus.record(tx, [event]);
      return changed;
    });

    this.announce(row);
    return updated;
  }

  /**
   * Confirms a checked import with the strategy and the choices per entry; the worker writes it
   * (`ApplyCampaignImportHandler`). The files it brings must fit the campaign's space (413 now).
   */
  async confirm(row: CampaignImportRow, viewer: RequestContext & { actorId: string }, options: ImportOptions, now: Date) {
    if (row.status !== "CHECKED" || !row.preview || !row.campaignId) {
      throw new ConflictError("The import is not waiting for a decision", { reason: "importNotChecked" });
    }
    const keys = new Set(row.preview.entries.map((entry) => entry.key));
    const unknown = Object.keys(options.actions).filter((key) => !keys.has(key));

    if (unknown.length > 0) throw new ValidationError("Choices for entries the import doesn't have", { keys: unknown });

    const dataset = row.preview.dataset;

    if (dataset && options.strategy === "COPY") throw new ValidationError("A dataset is written over or kept, never copied", { reason: "strategy" });
    if (!dataset) {
      await this.imports.parts().media.assertRoomFor({
        campaignId: row.campaignId,
        viewer,
        totalBytes: this.runner.mediaToStore(row.preview, options).bytes,
      });
    }

    const updated = await this.transactionManager.inTransaction(async (tx) => {
      const changed = await this.repository.updateFrom(tx, row.id, ["CHECKED"], {
        status: "APPLYING",
        options,
        requestedBy: viewer.actorId,
        progressDone: 0,
        progressTotal: dataset ? datasetTotal(dataset) : (row.preview?.entries.length ?? 0),
        startedAt: now,
        expiresAt: new Date(now.getTime() + OPEN_KEEP_MS),
      });

      if (!changed) throw new ConflictError("The import is not waiting for a decision", { reason: "importNotChecked" });
      const event: CampaignImportConfirmedEvent = {
        id: randomUUID(),
        name: CAMPAIGN_IMPORT_CONFIRMED_EVENT,
        occurredAt: now,
        campaignId: row.campaignId,
        actorId: viewer.actorId,
        payload: { importId: row.id },
      };

      await this.eventBus.record(tx, [event]);
      return changed;
    });

    this.announce(row);
    return updated;
  }

  /**
   * Confirms a checked import of a whole campaign: creates the campaign (name and ruleset chosen,
   * the owner's plan limit as when creating one), checks the space its files need (413, the
   * campaign goes again), and hands it to the worker, which builds it (read-only `IMPORTING`).
   */
  async confirmCampaign(row: CampaignImportRow, viewer: RequestContext & { actorId: string }, choice: { name: string; rulesetId: string }, now: Date) {
    const campaignPreview = row.preview?.campaign;

    if (row.status !== "CHECKED" || !row.preview || !campaignPreview) {
      throw new ConflictError("The import is not waiting for a decision", { reason: "importNotChecked" });
    }
    // The export brings its own copies of the rule content it uses.
    const input = CreateCampaignSchema.parse({
      name: choice.name,
      rulesetId: choice.rulesetId,
      officialContent: false,
      description: campaignPreview.description?.slice(0, 2000) || undefined,
    });
    const campaign = await this.lifecycle.create.execute(viewer, input);
    const options: ImportOptions = { strategy: "SKIP", actions: {}, campaign: { name: campaign.name, rulesetId: campaign.rulesetId } };

    try {
      await this.imports.parts().media.assertRoomFor({ campaignId: campaign.id, viewer, totalBytes: row.preview.mediaBytes });

      const updated = await this.transactionManager.inTransaction(async (tx) => {
        const changed = await this.repository.updateFrom(tx, row.id, ["CHECKED"], {
          status: "APPLYING",
          campaignId: campaign.id,
          options,
          progressDone: 0,
          progressTotal: campaignPreview.files.reduce((sum, file) => sum + file.records, 0),
          startedAt: now,
          expiresAt: new Date(now.getTime() + OPEN_KEEP_MS),
        });

        if (!changed) throw new ConflictError("The import is not waiting for a decision", { reason: "importNotChecked" });
        const event: CampaignImportConfirmedEvent = {
          id: randomUUID(),
          name: CAMPAIGN_IMPORT_CONFIRMED_EVENT,
          occurredAt: now,
          campaignId: campaign.id,
          actorId: viewer.actorId,
          payload: { importId: row.id },
        };

        await this.eventBus.record(tx, [event]);
        return changed;
      });

      this.announce(updated);
      return updated;
    } catch (error) {
      // Nothing was built yet: the empty campaign goes again, its place is free. A confirm that lost
      // to another one at the same moment deletes only its own campaign (`releaseCampaign` keeps
      // the winner's).
      await this.discardBuilt({ ...row, campaignId: campaign.id, options }, viewer);
      throw error;
    }
  }

  /** Drops an import and its file; one the worker is at can't be dropped (409 `importRunning`). */
  async remove(row: CampaignImportRow): Promise<void> {
    // Judged again in the delete itself: a confirm at the same moment may have started it.
    if (row.status === "CHECKING" || row.status === "APPLYING" || !(await this.repository.deleteUnlessRunning(this.db, row.id))) {
      throw new ConflictError("The import is under way", { reason: "importRunning" });
    }
    await this.removeFile(row);
    logEvent(LOG_EVENTS.campaignImport.deleted, { ids: [row.id] }, { campaignId: row.campaignId });
    if (row.status === "PAUSED") await this.discardBuilt(row);
    this.announce(row);
  }

  /**
   * Goes on with a paused import from where its last run stopped (the journal); the worker writes
   * the rest (`ApplyCampaignImportHandler`), with its automatic restarts counted afresh.
   */
  async resume(row: CampaignImportRow, actorId: string, now: Date): Promise<CampaignImportRow> {
    if (row.status !== "PAUSED") throw new ConflictError("The import is not paused", { reason: "importNotPaused" });

    const updated = await this.transactionManager.inTransaction(async (tx) => {
      const changed = await this.repository.updateFrom(tx, row.id, ["PAUSED"], {
        status: "APPLYING",
        writeRuns: 0,
        heartbeatAt: null,
        startedAt: now,
        expiresAt: new Date(now.getTime() + OPEN_KEEP_MS),
      });

      if (!changed) throw new ConflictError("The import is not paused", { reason: "importNotPaused" });
      await this.recordResumed(tx, changed, actorId, now);
      return changed;
    });

    logEvent(LOG_EVENTS.campaignImport.resumed, { id: row.id }, { campaignId: row.campaignId });
    this.announce(updated);
    return updated;
  }

  private async recordResumed(tx: AppDatabase, row: CampaignImportRow, actorId: string | null, now: Date): Promise<void> {
    const event: CampaignImportResumedEvent = {
      id: randomUUID(),
      name: CAMPAIGN_IMPORT_RESUMED_EVENT,
      occurredAt: now,
      campaignId: row.campaignId,
      actorId,
      payload: { importId: row.id },
    };

    await this.eventBus.record(tx, [event]);
  }

  /**
   * Looks after writes whose worker went silent (killed, restarted, its job lost or given up): one
   * nobody holds starts again from its journal, unless it was cut off as often as it may be, then
   * it is paused for the person to go on.
   */
  async watch(now: Date): Promise<void> {
    for (const row of await this.repository.listSilent(this.db, new Date(now.getTime() - SILENT_MS))) {
      const lock = await this.holdLock(writeLockKey(row.id));

      if (!lock) continue;
      try {
        if (row.writeRuns >= MAX_WRITE_RUNS) {
          await this.pause(row, now);
          continue;
        }
        const restarted = await this.transactionManager.inTransaction(async (tx) => {
          const changed = await this.repository.updateFrom(tx, row.id, ["APPLYING"], { heartbeatAt: now });

          if (changed) await this.recordResumed(tx, changed, null, now);
          return changed;
        });

        if (restarted) logEvent(LOG_EVENTS.campaignImport.resumed, { id: row.id }, { campaignId: row.campaignId });
      } finally {
        await lock.release();
      }
    }
  }

  /** Stops a write cut off too often: it waits for the person to go on or to drop it. */
  private async pause(row: CampaignImportRow, now: Date): Promise<void> {
    const paused = await this.repository.updateFrom(this.db, row.id, ["APPLYING"], {
      status: "PAUSED",
      heartbeatAt: null,
      expiresAt: new Date(now.getTime() + PAUSED_KEEP_MS),
    });

    if (!paused) return;
    logEvent(LOG_EVENTS.campaignImport.paused, { id: row.id, runs: row.writeRuns }, { campaignId: row.campaignId });
    this.announce(paused);
  }

  /** The worker reads the file and writes what it would do; a file that isn't ours fails here. */
  async check(importId: string): Promise<void> {
    await this.oneAtATime(() => this.checkNow(importId));
  }

  private async checkNow(importId: string): Promise<void> {
    const row = await this.repository.findAnyById(this.db, importId);

    if (!row || row.status !== "CHECKING") return;

    const startedAt = Date.now();

    try {
      const archive = await this.openArchive(row);

      try {
        const preview =
          row.contentType === DATASET_IMPORT_TYPE
            ? await this.checkDataset(row, archive)
            : row.contentType === CAMPAIGN_IMPORT_TYPE
            ? this.runner.checkCampaign(archive)
            : row.contentType === UPDATE_IMPORT_TYPE
              ? await this.updates.describeUpdate(
                row,
                archive,
                await this.runner.checkMixed({ campaignId: row.campaignId as string, archive, files: this.packageFilesOf(row) }),
              )
              : row.contentType === MIXED_IMPORT_TYPE || row.contentType === PACKAGE_IMPORT_TYPE
                ? await this.runner.checkMixed({ campaignId: row.campaignId as string, archive, files: this.packageFilesOf(row) })
                : await this.runner.check({ campaignId: row.campaignId as string, contentType: row.contentType, archive });
        const checked = row.autoConfirm
          ? await this.confirmQueued(row, preview)
          : await this.repository.updateFrom(this.db, row.id, ["CHECKING"], {
            status: "CHECKED",
            preview,
            checkedAt: new Date(),
            expiresAt: new Date(Date.now() + OPEN_KEEP_MS),
          });

        if (checked) {
          logEvent(
            LOG_EVENTS.campaignImport.checked,
            {
              id: row.id,
              entries: preview.dataset
                ? datasetTotal(preview.dataset)
                : preview.campaign
                  ? preview.campaign.files.reduce((sum, file) => sum + file.records, 0)
                  : preview.entries.length,
              duplicates: preview.dataset ? preview.dataset.updated + preview.dataset.kept.total : preview.entries.filter((entry) => entry.status === "DUPLICATE").length,
              invalid: preview.dataset ? preview.dataset.failed.total : preview.entries.filter((entry) => entry.invalid).length,
              durationMs: Date.now() - startedAt,
            },
            { campaignId: row.campaignId },
          );
        }
      } finally {
        await archive.close();
      }
    } catch (error) {
      await this.fail(row, error, "Checking a campaign import failed");
    }
    this.announce(row);
  }

  /** The worker writes a confirmed import, entry by entry, then drops the file. */
  async apply(importId: string): Promise<void> {
    await this.oneAtATime(() => this.applyNow(importId));
  }

  /**
   * Writes under the import's lock, so two workers never write it at once; a job finding it held
   * leaves it to the worker at it. A run after one that was cut off goes on from the journal.
   */
  private async applyNow(importId: string): Promise<void> {
    const found = await this.repository.findAnyById(this.db, importId);

    if (!found || found.status !== "APPLYING" || !found.preview || !found.options || !found.campaignId) return;
    const lock = await this.holdLock(writeLockKey(found.id));

    if (!lock) return;
    try {
      const row = await this.repository.claimWrite(this.db, found.id, new Date());

      if (!row) return;
      if (row.writeRuns > MAX_WRITE_RUNS) {
        await this.pause(row, new Date());
        return;
      }
      if (row.writeRuns > 1) logEvent(LOG_EVENTS.campaignImport.resumed, { id: row.id }, { campaignId: row.campaignId });
      const heartbeat = setInterval(() => {
        this.repository.beat(this.db, row.id, new Date()).catch((error: unknown) => {
          reportErrorInContext(error, "Could not renew the sign of life of an import", { task: "import-export.import", campaignId: row.campaignId });
        });
      }, HEARTBEAT_MS);

      try {
        await this.write(found, row, await loadImportJournal(this.db, this.repository, row.id));
      } finally {
        clearInterval(heartbeat);
      }
    } finally {
      await lock.release().catch((error: unknown) => {
        reportErrorInContext(error, "Could not let go of the lock of an import", { task: "import-export.import", campaignId: found.campaignId });
      });
    }
  }

  private async write(found: CampaignImportRow, row: CampaignImportRow, journal: ImportJournal): Promise<void> {
    if (!found.preview || !found.options || !found.campaignId) return;
    const campaignId = found.campaignId;

    const startedAt = Date.now();
    const preview: ImportPreview = found.preview;
    const options = found.options;

    try {
      const user = row.requestedBy ? await this.users.getOneBy({ userId: row.requestedBy }) : null;

      if (!user || user.status !== "ACTIVE") throw new ImportFileError("unexpected", "The person who confirmed is gone");

      const official = row.contentType === OFFICIAL_IMPORT_TYPE;
      const archive = await this.openArchive(row);
      const progress = this.progressWriter(row);

      try {
        // Official content comes released to players, an update of it too where it creates content.
        const release =
          official || isOfficialPackage(row) || (row.contentType === UPDATE_IMPORT_TYPE && row.officialReleaseId !== null);
        const writer = {
          context: { actorId: user.id, systemRole: user.systemRole },
          campaignId,
          db: this.db,
          release,
          rulesetIds: campaignId ? await this.libraryRulesets(this.db, campaignId, archive.campaign?.ruleset ?? null) : undefined,
        };
        const result =
          row.contentType === DATASET_IMPORT_TYPE
            ? await this.applyDataset(row, writer.context, archive, options, progress.report, journal)
            : row.contentType === CAMPAIGN_IMPORT_TYPE || official
            ? await this.runner.applyCampaign({ archive, writer, progress: progress.report, journal })
            : row.contentType === MIXED_IMPORT_TYPE || row.contentType === PACKAGE_IMPORT_TYPE || row.contentType === UPDATE_IMPORT_TYPE
              ? await this.runner.applyMixed({ archive, preview, options, writer, progress: progress.report, files: this.packageFilesOf(row), journal })
              : await this.runner.apply({
                campaignId,
                contentType: row.contentType,
                archive,
                preview,
                options,
                writer,
                progress: progress.report,
                journal,
              });

        await progress.flush();
        const finishedAt = new Date();
        const count = (outcome: string) =>
          result.dataset
            ? outcome === "CREATED"
              ? result.dataset.created
              : outcome === "UPDATED"
                ? result.dataset.updated
                : outcome === "SKIPPED"
                  ? result.dataset.kept.total + result.dataset.unchanged
                  : outcome === "FAILED"
                    ? result.dataset.failed.total
                    : 0
            : result.files
            ? result.files.reduce((sum, file) => sum + (outcome === "CREATED" ? file.written : outcome === "SKIPPED" ? file.skipped : outcome === "FAILED" ? file.failed : 0), 0)
            : result.entries.filter((entry) => entry.outcome === outcome).length;

        // Only while still writing: a run judged interrupted meanwhile stays failed.
        const done = await this.transactionManager.inTransaction(async (tx) => {
          const changed = await this.repository.updateFrom(tx, row.id, ["APPLYING"], {
            status: "DONE",
            result,
            progressDone: progress.total(),
            progressTotal: progress.total(),
            finishedAt,
            expiresAt: new Date(finishedAt.getTime() + DONE_KEEP_MS),
          });

          if (changed) await this.startFollowUp(tx, changed, finishedAt);
          return changed;
        });
        logEvent(
          LOG_EVENTS.campaignImport.completed,
          {
            id: row.id,
            created: count("CREATED") + count("COPIED"),
            updated: count("UPDATED"),
            skipped: count("SKIPPED"),
            failed: count("FAILED"),
            mediaFiles: result.mediaFiles,
            durationMs: Date.now() - startedAt,
          },
          { campaignId: row.campaignId },
        );
        if (done) await this.noteInstall(done, result, finishedAt);
      } finally {
        await archive.close();
      }
      await this.removeFile(row);
    } catch (error) {
      await this.fail(row, error, "Applying a campaign import failed");
    }
    this.announce(row);
  }

  /**
   * Drops imports whose time is up with their file, and fails checks and writes the worker never
   * finished within a day (`stale`).
   */
  async cleanup(now: Date): Promise<void> {
    for (const row of await this.repository.listStale(this.db, new Date(now.getTime() - DAY_MS), now)) {
      const failed = await this.transactionManager.inTransaction(async (tx) => {
        const changed = await this.repository.updateFrom(tx, row.id, ["CHECKING", "APPLYING", "PAUSED"], {
          status: "FAILED",
          failure: "stale",
          finishedAt: now,
          expiresAt: new Date(now.getTime() + DONE_KEEP_MS),
        });

        if (changed) await this.startFollowUp(tx, changed, now);
        return changed;
      });

      if (failed) {
        await this.removeFile(row);
        logEvent(LOG_EVENTS.campaignImport.failed, { id: row.id, failure: "stale" }, { campaignId: row.campaignId });
        await this.discardBuilt(row);
        this.announce(failed);
      }
    }

    const expired = await this.repository.listExpired(this.db, now);

    if (expired.length === 0) return;
    for (const row of expired) await this.removeFile(row);
    await this.repository.delete(this.db, expired.map((row) => row.id));
    for (const campaignId of new Set(expired.map((row) => row.campaignId))) {
      logEvent(
        LOG_EVENTS.campaignImport.deleted,
        { ids: expired.filter((row) => row.campaignId === campaignId).map((row) => row.id) },
        { campaignId },
      );
    }
    for (const row of expired) this.announce(row);
  }

  /**
   * The check of a dataset: what writing it would do, as the account that uploaded it (only an
   * administrator into official content). Content changed here is reported, overwriting is chosen
   * when confirming.
   */
  private async checkDataset(row: CampaignImportRow, archive: ImportArchive): Promise<ImportPreview> {
    const context = await this.datasetContext(row);
    const report = await this.datasets.importArchive({
      context,
      campaignId: row.campaignId,
      archive,
      overwrite: false,
      check: true,
      progress: () => undefined,
    });
    const dataset = datasetSummaryOf(report);

    return { entries: [], mediaFiles: dataset.mediaFiles, mediaBytes: 0, dataset };
  }

  private async applyDataset(
    row: CampaignImportRow,
    context: RequestContext & { actorId: string },
    archive: ImportArchive,
    options: ImportOptions,
    progress: (done: number, total: number) => Promise<void>,
    journal: ImportJournal,
  ): Promise<ImportResult> {
    await this.assertDatasetPlace(row.campaignId, context);
    try {
      const report = await this.datasets.importArchive({
        context,
        campaignId: row.campaignId,
        archive,
        overwrite: options.strategy === "OVERWRITE",
        check: false,
        progress: (done, total) => void progress(done, total),
        decided: Object.keys(options.actions).length > 0 ? options.actions : undefined,
        onPlanned: (actions) => this.repository.update(this.db, row.id, { options: { ...options, actions } }).then(() => undefined),
        journal,
      });
      const dataset = datasetSummaryOf(report);

      return { entries: [], mediaFiles: dataset.mediaFiles, dataset };
    } catch (error) {
      if (error instanceof StorageError && error.code === "STORAGE_QUOTA_EXCEEDED") {
        throw new ImportFileError("storageFull", "The dataset's files don't fit the space");
      }
      throw error;
    }
  }

  /** Who brings a dataset in: the account that uploaded it, still an active administrator. */
  private async datasetContext(row: CampaignImportRow): Promise<RequestContext & { actorId: string }> {
    const user = row.requestedBy ? await this.users.getOneBy({ userId: row.requestedBy }) : null;

    if (!user || user.status !== "ACTIVE") throw new ImportFileError("unexpected", "The person who uploaded the dataset is gone");
    const context = { actorId: user.id, systemRole: user.systemRole };

    await this.assertDatasetPlace(row.campaignId, context);
    return context;
  }

  /**
   * A dataset goes only into official content (a ruleset's workbench, the official library) and
   * only by an administrator; anything else is refused before the upload starts (403) and again
   * when the worker reads it.
   */
  async assertDatasetPlace(campaignId: string | null, context: RequestContext): Promise<void> {
    if (!isSysAdminRole(context.systemRole)) throw new ForbiddenError("Only administrators bring datasets in", { reason: "datasetNotAllowed" });
    const campaign = campaignId ? await this.campaigns.findExportedCampaign(this.db, campaignId) : null;

    if (!campaign?.official || campaign.kind === "OFFICIAL") {
      throw new ForbiddenError("Datasets go into a workbench or the official library only", { reason: "datasetNotAllowed" });
    }
  }

  /** Whether the ruleset has official content a campaign could take over without a released version. */
  async hasOfficialContent(rulesetId: string, campaignId: string): Promise<boolean> {
    return (await this.officialPackage.count(this.db, rulesetId, campaignId)) > 0;
  }

  /** One kind of the official content of the campaign's ruleset by name, with what the campaign holds already. */
  officialEntries(rulesetId: string, campaignId: string, kind: string) {
    return this.officialPackage.entries(this.db, rulesetId, campaignId, kind);
  }

  /** The file of an import; official content without a released version is read as it is now. */
  private async openArchive(row: CampaignImportRow): Promise<ImportArchive> {
    const only = { kind: row.onlyKind, assetIds: row.onlyAssetIds };

    if (!row.storageKey) return this.currentOfficialContent(row.campaignId as string, only);
    const archive = await openImportArchive(this.storage, row.storageKey, row.mimeType, this.isDataFile);

    return only.kind || only.assetIds ? { ...archive, files: narrowOfficial(archive.files, only) } : archive;
  }

  private async currentOfficialContent(campaignId: string, only: OfficialSelection): Promise<ImportArchive> {
    const campaign = await this.campaigns.findExportedCampaign(this.db, campaignId);

    if (!campaign) throw new ImportFileError("unexpected", "The campaign is gone");
    return this.officialPackage.archive(this.db, campaign.rulesetId, campaignId, only);
  }

  /** The kinds a marketplace package or an update brings (rule content included); other imports their usual ones. */
  private packageFilesOf(row: Pick<CampaignImportRow, "contentType">): ReadonlySet<string> | undefined {
    if (row.contentType === UPDATE_IMPORT_TYPE) return new Set([...this.updates.updateFiles(), ...PACKAGE_PART_FILES]);
    return row.contentType === PACKAGE_IMPORT_TYPE ? new Set([...PACKAGE_CONTENT_FILES, ...PACKAGE_PART_FILES]) : undefined;
  }

  /** Notes what the campaign took over with the import; a failure leaves the import done and is reported. */
  private async noteInstall(row: CampaignImportRow, result: ImportResult, at: Date): Promise<void> {
    try {
      await this.updates.recordDone(row, result, at);
    } catch (error) {
      // The content is there; only its updates wouldn't be offered until the next import of the package.
      reportErrorInContext(error, "Could not note what a campaign took over", { task: "import-export.import", campaignId: row.campaignId });
    }
  }

  /**
   * Starts adopting a marketplace package version: an import whose file is the version's (it
   * stays with the version), checked by the worker right away like an uploaded one. Into a
   * campaign (content package) or, without one, as the account's import of a whole campaign.
   */
  async startPackageImport(input: {
    campaignId: string | null;
    actorId: string;
    packageId: string | null;
    packageVersionId: string | null;
    /** For an update (`content_type` `update`): what it updates and, for the official package, the release. */
    update?: { installId: string; officialReleaseId: string | null };
    /** The official version a campaign takes over (a package import of its file); null for the content as it is now. */
    officialReleaseId?: string | null;
    /** Only this kind of the official content, with what it names. */
    onlyKind?: string | null;
    /** Only these pieces of the official content (official ids), with what they name. */
    onlyAssetIds?: string[] | null;
    storageKey: string;
    sizeBytes: number;
    fileName: string;
    now: Date;
  }): Promise<CampaignImportRow> {
    const row = await this.transactionManager.inTransaction(async (tx) => {
      if (input.campaignId) {
        await this.campaigns.lockCampaign(tx, input.campaignId);
        if (await this.repository.findOpen(tx, input.campaignId, input.now)) {
          throw new ConflictError("An import of this campaign is under way", { reason: "importRunning" });
        }
      } else {
        await lockForKey(tx, `campaign-imports:${input.actorId}`);
        if (await this.repository.findOpenCampaignImport(tx, input.actorId, input.now)) {
          throw new ConflictError("An import of a campaign is under way", { reason: "importRunning" });
        }
      }

      const created = await this.repository.create(tx, {
        campaignId: input.campaignId,
        requestedBy: input.actorId,
        contentType: input.update ? UPDATE_IMPORT_TYPE : input.campaignId ? PACKAGE_IMPORT_TYPE : CAMPAIGN_IMPORT_TYPE,
        fileName: input.fileName.slice(0, 255) || "package",
        mimeType: "application/zip",
        sizeBytes: Math.max(1, input.sizeBytes),
        partSizeBytes: PART_SIZE_BYTES,
        storageKey: input.storageKey,
        packageId: input.packageId,
        packageVersionId: input.packageVersionId,
        officialReleaseId: input.update?.officialReleaseId ?? input.officialReleaseId ?? null,
        onlyKind: input.onlyKind ?? null,
        onlyAssetIds: input.onlyAssetIds ?? null,
        updateInstallId: input.update?.installId ?? null,
        status: "CHECKING",
        createdAt: input.now,
        startedAt: input.now,
        expiresAt: new Date(input.now.getTime() + OPEN_KEEP_MS),
      });
      const event: CampaignImportUploadedEvent = {
        id: randomUUID(),
        name: CAMPAIGN_IMPORT_UPLOADED_EVENT,
        occurredAt: input.now,
        campaignId: input.campaignId,
        actorId: input.actorId,
        payload: { importId: created.id },
      };

      await this.eventBus.record(tx, [event]);
      return created;
    });

    logEvent(
      LOG_EVENTS.campaignImport.requested,
      { id: row.id, contentType: row.contentType, sizeBytes: row.sizeBytes },
      { campaignId: input.campaignId },
    );
    this.announce(row);
    return row;
  }

  /** Deletes an import's file or aborts its open upload; best effort (the campaign purge too). */
  async removeFile(
    row: Pick<CampaignImportRow, "storageKey" | "storageUploadId" | "campaignId" | "packageVersionId" | "officialReleaseId">,
  ): Promise<void> {
    // The official package without release has no file; a release's or a package version's stays with it.
    if (!row.storageKey || row.packageVersionId || row.officialReleaseId) return;
    try {
      if (row.storageUploadId) await this.storage.abortMultipartUpload(row.storageKey, row.storageUploadId);
      else await this.storage.delete(row.storageKey);
    } catch (error) {
      // A file left behind costs space only; the next cleanup of the same import tries again.
      reportErrorInContext(error, "Could not delete the file of a campaign import", {
        task: "import-export.cleanup",
        campaignId: row.campaignId,
      });
    }
  }

  /**
   * Confirms a queued package import right after its check, as the person who created the
   * campaign: everything new is created, duplicates are skipped. Files that don't fit the campaign's
   * space fail it (`storageFull`).
   */
  private async confirmQueued(row: CampaignImportRow, preview: ImportPreview): Promise<CampaignImportRow | null> {
    const options: ImportOptions = { strategy: "SKIP", actions: {} };
    const user = row.requestedBy ? await this.users.getOneBy({ userId: row.requestedBy }) : null;

    if (!user || user.status !== "ACTIVE" || !row.campaignId) throw new ImportFileError("unexpected", "The person who created the campaign is gone");
    try {
      await this.imports.parts().media.assertRoomFor({
        campaignId: row.campaignId,
        viewer: { actorId: user.id, systemRole: user.systemRole },
        totalBytes: this.runner.mediaToStore(preview, options).bytes,
      });
    } catch (error) {
      if (!(error instanceof StorageError && error.code === "STORAGE_QUOTA_EXCEEDED")) throw error;
      throw new ImportFileError("storageFull", "The package's files don't fit the campaign's space");
    }
    const now = new Date();
    const campaignId = row.campaignId;

    return this.transactionManager.inTransaction(async (tx) => {
      const changed = await this.repository.updateFrom(tx, row.id, ["CHECKING"], {
        status: "APPLYING",
        preview,
        options,
        checkedAt: now,
        progressDone: 0,
        progressTotal: preview.entries.length,
        startedAt: now,
        expiresAt: new Date(now.getTime() + OPEN_KEEP_MS),
      });

      if (changed) {
        const event: CampaignImportConfirmedEvent = {
          id: randomUUID(),
          name: CAMPAIGN_IMPORT_CONFIRMED_EVENT,
          occurredAt: now,
          campaignId,
          actorId: user.id,
          payload: { importId: row.id },
        };

        await this.eventBus.record(tx, [event]);
      }
      return changed;
    });
  }

  private async fail(row: CampaignImportRow, error: unknown, message: string): Promise<void> {
    const failure = error instanceof ImportFileError ? error.failure : error instanceof StorageError ? "storage" : "unexpected";
    const now = new Date();
    const failed = await this.transactionManager.inTransaction(async (tx) => {
      const changed = await this.repository.updateFrom(tx, row.id, ["CHECKING", "APPLYING"], {
        status: "FAILED",
        failure,
        finishedAt: now,
        expiresAt: new Date(now.getTime() + DONE_KEEP_MS),
      });

      if (changed) await this.startFollowUp(tx, changed, now);
      return changed;
    });

    if (!failed) return;
    await this.removeFile({ ...row, storageUploadId: null });
    logEvent(LOG_EVENTS.campaignImport.failed, { id: row.id, failure }, { campaignId: row.campaignId });
    if (row.status === "APPLYING") await this.discardBuilt(row);
    // A file that isn't ours is the person's mistake, said in the import; everything else is ours.
    if (!(error instanceof ImportFileError) || failure === "unexpected") {
      reportErrorInContext(error, message, { task: "import-export.import", campaignId: row.campaignId });
    }
  }

  /** Progress is written at most every two seconds and once more at the end; each write tells the browsers. */
  private progressWriter(row: CampaignImportRow) {
    let latest = { done: 0, total: row.progressTotal };
    let written = 0;
    let pending: Promise<void> = Promise.resolve();

    return {
      report: async (done: number, total: number) => {
        latest = { done, total };
        if (Date.now() - written < PROGRESS_INTERVAL_MS) return;
        written = Date.now();
        pending = pending
          .then(async () => {
            await this.repository.update(this.db, row.id, { progressDone: Math.min(latest.done, latest.total), progressTotal: latest.total });
            this.announce(row);
          })
          .catch((error: unknown) => {
            // Progress is a hint; the import goes on and its end writes the final state.
            reportErrorInContext(error, "Could not note the progress of a campaign import", {
              task: "import-export.import",
              campaignId: row.campaignId,
            });
          });
      },
      flush: () => pending,
      total: () => latest.total,
    };
  }

  /**
   * A campaign an import of a whole campaign began to build goes again when the import fails: the
   * import lets go of it first (the purge deletes the campaign's imports), then the campaign is
   * deleted for good as its owner would. Best effort: what fails is reported, the import stays failed.
   */
  private async discardBuilt(
    row: Pick<CampaignImportRow, "id" | "contentType" | "campaignId" | "options" | "requestedBy">,
    viewer?: RequestContext & { actorId: string },
  ): Promise<void> {
    if (row.contentType !== CAMPAIGN_IMPORT_TYPE || !row.campaignId || !row.options?.campaign) return;
    const campaignId = row.campaignId;

    try {
      const user = viewer ? null : row.requestedBy ? await this.users.getOneBy({ userId: row.requestedBy }) : null;
      const context = viewer ?? (user ? { actorId: user.id, systemRole: user.systemRole } : null);

      if (!context) throw new Error("The account that imported the campaign is gone");
      await this.repository.releaseCampaign(this.db, row.id, campaignId);
      await this.lifecycle.discard.execute(context, { campaignId, confirmName: row.options.campaign.name });
    } catch (error) {
      reportErrorInContext(error, "Could not delete the campaign of a failed campaign import", {
        task: "import-export.import",
        campaignId,
      });
    }
  }

  /**
   * Tells who follows the import: the account that imports (its "done" note shows on any page;
   * for a whole campaign the dashboard), and for an import into a campaign its game masters and editors.
   */
  private announce(row: Pick<CampaignImportRow, "contentType" | "campaignId" | "requestedBy">): void {
    const message = { resource: "imports", campaignId: row.campaignId } as const;
    if (row.requestedBy) this.realtime.invalidate({ kind: "user", userId: row.requestedBy }, message);
    // A campaign the official package fills is read-only until then: its members load it again.
    if (row.contentType === OFFICIAL_IMPORT_TYPE && row.campaignId) {
      this.realtime.invalidate({ kind: "campaignMembers", campaignId: row.campaignId }, { resource: "campaign", campaignId: row.campaignId });
    }
    if (row.contentType !== CAMPAIGN_IMPORT_TYPE && row.campaignId) {
      this.realtime.invalidate({ kind: "campaignEditors", campaignId: row.campaignId }, message);
    }
  }
}

/** Every entry a dataset's check found, for the progress of its write. */
function datasetTotal(dataset: DatasetSummary): number {
  return dataset.created + dataset.updated + dataset.kept.total + dataset.failed.total;
}

/** The lock a worker holds while it writes an import. */
function writeLockKey(importId: string): string {
  return `campaign-import-write:${importId}`;
}
