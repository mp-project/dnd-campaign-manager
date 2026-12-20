import { randomUUID } from "node:crypto";
import type { Readable } from "node:stream";

import type { AppDatabase, TransactionManager } from "#core/db/pool";
import type { EmailPort } from "#core/email/port";
import { ConflictError, NotFoundError } from "#core/error/http/index";
import type { EventBus } from "#core/events/EventBus";
import type { HistoryPort } from "#core/history/types";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import { reportErrorInContext } from "#core/log/reportError";
import type { RequestContext } from "#core/http/requestContext";
import type { StoragePort } from "#core/storage/port";
import { toShortId } from "#core/text/shortId";
import { nameBasedUuid } from "#core/uuid";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { ImportPreview, ImportPreviewEntry, ImportResult } from "#src/modules/import-export/domain/CampaignImport";
import {
  CAMPAIGN_IMPORT_TYPE,
  type CampaignImportRow,
  type ContentInstallRow,
  OFFICIAL_IMPORT_TYPE,
  type OfficialReleaseRow,
  isOfficialPackage,
  PACKAGE_IMPORT_TYPE,
  UPDATE_IMPORT_TYPE,
} from "#src/modules/import-export/domain/entities/CampaignImportsTable";
import type { CampaignImportsRepository } from "#src/modules/import-export/domain/repository/CampaignImportsRepository";
import type { ContentUpdatesRepository } from "#src/modules/import-export/domain/repository/ContentUpdatesRepository";
import { contentUpdatePush, renderContentUpdateEmail } from "#src/modules/import-export/email/ContentUpdateMessages";
import {
  CONTENT_VERSION_RELEASED_EVENT,
  type ContentVersionReleasedEvent,
} from "#src/modules/import-export/events/CampaignImportEvents";
import type { ExportRecord } from "#src/modules/import-export/exports/CampaignExports";
import type { CampaignImports, ImportRecord } from "#src/modules/import-export/imports/CampaignImports";
import { type ImportArchive, openImportArchive } from "#src/modules/import-export/imports/ImportArchive";
import type { CampaignExportBuilder } from "#src/modules/import-export/service/CampaignExportBuilder";
import { GAME_STATE_FILES } from "#src/modules/import-export/service/PackageSnapshots";
import type { NotificationsModuleDependencies } from "#src/modules/notifications/index";
import type { RulesetModuleDependencies } from "#src/modules/ruleset/index";
import type { UsersModuleDependencies } from "#src/modules/users/index";

type SourceKind = ContentInstallRow["sourceKind"];

/** A version of a package as updates describe it. */
type PackageVersionInfo = {
  packageId: string;
  /** A package of its author's library rather than of the marketplace. */
  library: boolean;
  /** Marked as official by the administrators. */
  official: boolean;
  versionId: string;
  /** The package's title as this version names it. */
  title: string;
  label: string;
  /** What changed (the version's changelog). */
  note: string | null;
  storageKey: string | null;
  sizeBytes: number | null;
  /** When it was submitted: a newer version is offered, an older one (after a revoked approval) not. */
  at: Date;
};

/**
 * What the marketplace tells about its packages (it sits above this module and registers this):
 * the version others see of each package and any version by id.
 */
type PackageUpdateSource = {
  /** The listed version of each package; packages not listed (withdrawn, locked) are missing. */
  listed(db: AppDatabase, packageIds: readonly string[]): Promise<Map<string, PackageVersionInfo>>;
  version(db: AppDatabase, versionId: string): Promise<PackageVersionInfo | null>;
  /** Library entries among these packages whose content changed in the library since their newest version. */
  libraryBehind(db: AppDatabase, packageIds: readonly string[]): Promise<Set<string>>;
};

type VersionInfo = Omit<PackageVersionInfo, "packageId">;

type DescribedSource = { title: string; library: boolean; official: boolean; installed: VersionInfo | null; latest: VersionInfo | null };

/** What an update entry is, compared with the version the campaign holds. */
type UpdateChange = "NEW" | "CHANGED" | "UNCHANGED";

/**
 * Parts of a record that say nothing about its content: pictures (an update doesn't bring them), and
 * what each copy keeps for itself (its slug, release, how it fits rulesets), which differs between
 * global content and a workbench's copy of it.
 */
const COMPARE_IGNORED = new Set(["createdAt", "updatedAt", "origin", "media", "slug", "releasedToPlayers", "rulesetPolicy"]);

/** Where a campaign's updates open in the app. */
const UPDATES_PATH = "einstellungen/daten";

/**
 * Updates of content a campaign took over: the official package of its ruleset (versions released
 * by maintainers, `official_releases`) and marketplace packages (approved versions). Each import of
 * a package notes it as the campaign's install and hands it its copies with the history's state;
 * a newer version is offered (letter to the game master, the campaign's list) and taken over as an
 * import of its file, compared per entry with the version held and the campaign's own changes.
 */
export class ContentUpdatesService {
  private packageSource: PackageUpdateSource | null = null;

  constructor(
    private readonly db: AppDatabase,
    private readonly transactionManager: TransactionManager,
    private readonly repository: ContentUpdatesRepository,
    private readonly importsRepository: CampaignImportsRepository,
    private readonly storage: StoragePort,
    private readonly eventBus: EventBus,
    private readonly history: HistoryPort,
    private readonly builder: CampaignExportBuilder,
    private readonly imports: CampaignImports,
    private readonly rulesets: RulesetModuleDependencies["service"],
    private readonly campaigns: CampaignsModuleDependencies["service"],
    private readonly users: UsersModuleDependencies["service"],
    private readonly notifications: NotificationsModuleDependencies["service"],
    private readonly email: { port: EmailPort | null; frontendOrigin: string },
    /** Whether a data file is one an export writes. */
    private readonly isDataFile: (name: string) => boolean,
    /** The official package of a ruleset as it is now: its workbench's content (else the global rule content fitting it). */
    private readonly officialData: (
      db: AppDatabase,
      rulesetId: string,
    ) => Promise<{ data: Map<string, ExportRecord[]>; workbenchId: string | null }>,
  ) {}

  /** For the marketplace: how its packages' versions are found. */
  registerPackageSource(source: PackageUpdateSource): void {
    this.packageSource = source;
  }

  /** The kinds of content an update brings: everything but the campaign's settings and the game's state. */
  updateFiles(): ReadonlySet<string> {
    return new Set(
      this.imports
        .types()
        .map((type) => type.file)
        .filter((file) => file !== "settings" && !GAME_STATE_FILES.has(file)),
    );
  }

  // Official releases

  /**
   * Releases a new version of a ruleset's official package (administrators): freezes the official
   * content (the workbench's, without one the global rule content fitting the ruleset) as a file,
   * then offers it to campaigns holding an older one. 404 for an unknown ruleset, 409 `labelTaken`,
   * `noOfficialContent`.
   */
  async release(input: { rulesetId: string; label: string; note: string | null; actorId: string | null }): Promise<OfficialReleaseRow> {
    const [ruleset] = await this.rulesets.listSummaries(this.db, { ids: [input.rulesetId] });

    if (!ruleset) throw new NotFoundError("Ruleset not found");
    if (await this.repository.findReleaseByLabel(this.db, ruleset.id, input.label)) {
      throw new ConflictError("This label is taken", { reason: "labelTaken" });
    }
    const { data, workbenchId } = await this.officialData(this.db, ruleset.id);

    if (data.size === 0) throw new ConflictError("The ruleset has no official content", { reason: "noOfficialContent" });
    if (workbenchId) await this.shareMedia(data, workbenchId, input.actorId);
    const row = await this.repository.createRelease(this.db, {
      rulesetId: ruleset.id,
      label: input.label,
      note: input.note,
      releasedBy: input.actorId,
    });
    const key = `official/${ruleset.id}/${row.id}.zip`;

    try {
      const built = await this.builder.writeOfficialPackage({
        key,
        campaign: { name: ruleset.name, description: null, ruleset: { code: ruleset.code, editionYear: ruleset.editionYear } },
        data,
        exportedAt: row.createdAt,
      });
      const readyAt = new Date();
      const ready = await this.transactionManager.inTransaction(async (tx) => {
        const updated = await this.repository.updateRelease(tx, row.id, {
          status: "READY",
          storageKey: key,
          sizeBytes: built.sizeBytes,
          counts: built.counts,
          readyAt,
        });

        await this.announce(tx, { sourceKind: "OFFICIAL", sourceId: ruleset.id, versionId: row.id, at: readyAt });
        return updated as OfficialReleaseRow;
      });

      logEvent(LOG_EVENTS.officialRelease.released, {
        id: row.id,
        rulesetId: ruleset.id,
        records: Object.values(built.counts).reduce((sum, value) => sum + value, 0),
        sizeBytes: built.sizeBytes,
      });
      return ready;
    } catch (error) {
      await this.repository.updateRelease(this.db, row.id, { status: "FAILED", failure: "unexpected" });
      logEvent(LOG_EVENTS.officialRelease.failed, { id: row.id, rulesetId: ruleset.id, failure: "unexpected" });
      await this.storage.delete(key).catch((cleanup: unknown) => {
        // A file left behind costs space only.
        reportErrorInContext(cleanup, "Could not delete the file of a failed official release", { task: "import-export.release" });
      });
      throw error;
    }
  }

  /**
   * The pictures and music of a version from a workbench, frozen as shared files (once per content,
   * whichever version brings it): the records name them, and `media-files` describes them, so
   * campaigns taking the version over refer to them instead of storing copies of their own.
   */
  async shareMedia(data: Map<string, ExportRecord[]>, workbenchId: string, actorId: string | null): Promise<void> {
    const assignments = [...data.values()].flat().flatMap((record) => (Array.isArray(record.media) ? (record.media as ExportRecord[]) : []));
    const mediaIds = assignments.flatMap((assignment) => (typeof assignment.mediaId === "string" ? [assignment.mediaId] : []));

    if (mediaIds.length === 0) return;
    const shared = await this.imports.parts().media.freezeShared({
      campaignId: workbenchId,
      mediaIds,
      actorId: actorId ?? (await this.users.systemAccountId()),
    });

    for (const records of data.values()) {
      for (const record of records) {
        if (!Array.isArray(record.media)) continue;
        // A file not delivered (still being scanned, blocked) stays out with its assignment.
        record.media = (record.media as ExportRecord[]).flatMap((assignment) => {
          const file = shared.get(assignment.mediaId as string);

          return file ? [{ ...assignment, mediaId: file.id }] : [];
        });
      }
    }
    data.set("media-files", [...new Map([...shared.values()].map((file) => [file.id as string, file])).values()]);
  }

  /** Releases of one ruleset or of all, newest first. */
  async listReleases(rulesetId: string | null): Promise<(OfficialReleaseRow & { rulesetCode: string })[]> {
    const rows = await this.repository.listReleases(this.db, rulesetId);
    const codes = new Map(
      (await this.rulesets.listSummaries(this.db, { ids: rows.map((row) => row.rulesetId) })).map((ruleset) => [ruleset.id, ruleset.code]),
    );

    return rows.map((row) => ({ ...row, rulesetCode: codes.get(row.rulesetId) ?? "" }));
  }

  /** A ready release's file, with the headers it downloads under. 404 when there is none. */
  async releaseFile(releaseId: string): Promise<{ stream: Readable; headers: Record<string, string> }> {
    const row = await this.repository.findRelease(this.db, releaseId);
    const [ruleset] = row ? await this.rulesets.listSummaries(this.db, { ids: [row.rulesetId] }) : [];

    if (!row?.storageKey || !ruleset || !(await this.storage.exists(row.storageKey))) throw new NotFoundError("Release file not found");
    const fileName = `${ruleset.code} ${row.label}.zip`;

    return {
      stream: await this.storage.getStream(row.storageKey),
      headers: {
        "content-type": "application/zip",
        "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      },
    };
  }

  /**
   * What a release would change now, compared with the newest one (everything is new without one):
   * entries new, changed (with the fields) or no longer there, and how many stay as they were.
   */
  async pendingChanges(rulesetId: string): Promise<{
    since: { id: string; label: string; readyAt: Date | null } | null;
    entries: VersionChange[];
    unchanged: number;
  }> {
    const latest = await this.latestRelease(this.db, rulesetId);
    const files = this.updateFiles();
    const now = recordsOf(archiveOf((await this.officialData(this.db, rulesetId)).data), files);
    const before = latest?.storageKey ? await openImportArchive(this.storage, latest.storageKey, "application/zip", this.isDataFile) : null;

    try {
      const old = before ? recordsOf(before, files) : null;
      const { entries, unchanged } = compareVersions(old, now);

      entries.sort((a, b) => a.file.localeCompare(b.file) || a.name.localeCompare(b.name));

      return { since: latest ? { id: latest.id, label: latest.label, readyAt: latest.readyAt } : null, entries, unchanged };
    } finally {
      await before?.close();
    }
  }

  /** The newest ready release of a ruleset a new campaign takes its official package from; null: the content as it is now. */
  async latestRelease(db: AppDatabase, rulesetId: string): Promise<OfficialReleaseRow | null> {
    return (await this.repository.findLatestReady(db, [rulesetId])).get(rulesetId) ?? null;
  }

  /** Records, in the action making it available, that a new version of a package is out. */
  async announce(tx: AppDatabase, input: { sourceKind: SourceKind; sourceId: string; versionId: string; at: Date }): Promise<void> {
    const event: ContentVersionReleasedEvent = {
      id: randomUUID(),
      name: CONTENT_VERSION_RELEASED_EVENT,
      occurredAt: input.at,
      campaignId: null,
      actorId: null,
      payload: { sourceKind: input.sourceKind, sourceId: input.sourceId, versionId: input.versionId },
    };

    await this.eventBus.record(tx, [event]);
  }

  // Installs

  /**
   * After an import is done: the official package or a marketplace package becomes (or, for an
   * update, moves on as) the campaign's install, and the copies it wrote belong to it, each with the
   * state of its history now, so later entries count as the campaign's own changes.
   */
  async recordDone(row: CampaignImportRow, result: ImportResult, at: Date): Promise<void> {
    const campaignId = row.campaignId;

    if (!campaignId) return;
    const written = result.entries
      .filter((entry) => (entry.outcome === "CREATED" || entry.outcome === "UPDATED") && entry.assetId)
      .map((entry) => entry.assetId as string);
    let installId: string;
    let assetIds: string[] | null = written;

    if (row.contentType === OFFICIAL_IMPORT_TYPE && row.options?.campaign) {
      installId = (await this.repository.upsertInstall(this.db, {
        campaignId,
        sourceKind: "OFFICIAL",
        sourceId: row.options.campaign.rulesetId,
        versionId: row.officialReleaseId,
        at,
      })).id;
      assetIds = null;
    } else if ((row.contentType === PACKAGE_IMPORT_TYPE || row.contentType === CAMPAIGN_IMPORT_TYPE) && row.packageId) {
      installId = (await this.repository.upsertInstall(this.db, {
        campaignId,
        sourceKind: "PACKAGE",
        sourceId: row.packageId,
        versionId: row.packageVersionId,
        at,
      })).id;
      // A campaign built from a package holds only its copies; results there name only failures.
      if (row.contentType === CAMPAIGN_IMPORT_TYPE) assetIds = null;
    } else if (isOfficialPackage(row)) {
      const rulesetId = (await this.campaigns.findExportedCampaign(this.db, campaignId))?.rulesetId;

      if (!rulesetId) return;
      // Taking over what was missing brings the rest of the content to no newer version.
      const held = await this.findInstallOf(this.db, campaignId, "OFFICIAL", rulesetId);

      installId = (held ?? (await this.repository.upsertInstall(this.db, {
        campaignId,
        sourceKind: "OFFICIAL",
        sourceId: rulesetId,
        versionId: row.officialReleaseId,
        at,
      }))).id;
    } else if (row.contentType === UPDATE_IMPORT_TYPE && row.updateInstallId) {
      installId = row.updateInstallId;
      await this.repository.updateInstall(this.db, installId, { versionId: row.officialReleaseId ?? row.packageVersionId, updatedAt: at });
    } else {
      return;
    }

    const attached = await this.repository.attachCopies(this.db, campaignId, installId, assetIds);
    const sequences = await this.history.latestAssetSequences(this.db, attached);

    await this.repository.markSynced(this.db, new Map(attached.map((assetId) => [assetId, sequences.get(assetId) ?? 0])));
  }

  /** The campaign's install of a package or official content, if it took it over. */
  async findInstallOf(db: AppDatabase, campaignId: string, sourceKind: SourceKind, sourceId: string): Promise<ContentInstallRow | null> {
    return (
      (await this.repository.listInstalls(db, campaignId)).find(
        (install) => install.sourceKind === sourceKind && install.sourceId === sourceId,
      ) ?? null
    );
  }

  /** Which of these campaigns hold which of these marketplace packages: campaign ids by package id. */
  async campaignsHolding(campaignIds: readonly string[], packageIds: readonly string[]): Promise<Map<string, string[]>> {
    const holding = new Map<string, string[]>();

    for (const row of await this.repository.listPackageInstallsAmong(this.db, campaignIds, packageIds)) {
      holding.set(row.packageId, [...(holding.get(row.packageId) ?? []), row.campaignId]);
    }
    return holding;
  }

  /** What the campaign took over, each with the version it holds and a newer one when there is. */
  async list(campaignId: string) {
    const installs = await this.repository.listInstalls(this.db, campaignId);
    const described = await this.describe(installs);
    const libraryIds = installs.filter((install) => described.get(install.id)?.library).map((install) => install.sourceId);
    const behind = libraryIds.length > 0 && this.packageSource ? await this.packageSource.libraryBehind(this.db, libraryIds) : new Set<string>();

    return installs.map((install) => {
      const source = described.get(install.id) as DescribedSource;

      return {
        id: install.id,
        source: { kind: install.sourceKind, id: install.sourceId, title: source.title, library: source.library, official: source.official },
        installed: source.installed ? { versionId: source.installed.versionId, label: source.installed.label } : null,
        available: availableOf(install, source),
        libraryChanged: install.sourceKind === "PACKAGE" && behind.has(install.sourceId),
        installedAt: install.installedAt,
        updatedAt: install.updatedAt,
      };
    });
  }

  /**
   * Starts updating an install to the newest version: an import of that version's file, checked by
   * the worker and compared per entry (`describeUpdate`). 409 `noUpdate` without a newer version.
   */
  async start(
    input: { campaignId: string; installId: string; actorId: string; now: Date },
    startImport: (file: {
      contentType: string;
      storageKey: string;
      sizeBytes: number;
      fileName: string;
      packageId: string | null;
      packageVersionId: string | null;
      officialReleaseId: string | null;
      updateInstallId: string;
    }) => Promise<CampaignImportRow>,
  ): Promise<CampaignImportRow> {
    const install = await this.repository.findInstall(this.db, input.campaignId, input.installId);

    if (!install) throw new NotFoundError("Install not found");
    const source = (await this.describe([install])).get(install.id) as DescribedSource;
    const available = availableOf(install, source);

    if (!available || !source.latest?.storageKey) throw new ConflictError("No newer version", { reason: "noUpdate" });
    const official = install.sourceKind === "OFFICIAL";

    return startImport({
      contentType: UPDATE_IMPORT_TYPE,
      storageKey: source.latest.storageKey,
      sizeBytes: source.latest.sizeBytes ?? 1,
      fileName: `${source.title} ${available.label}.zip`,
      packageId: official ? null : install.sourceId,
      packageVersionId: official ? null : available.versionId,
      officialReleaseId: official ? available.versionId : null,
      updateInstallId: install.id,
    });
  }

  /**
   * Takes the official content of the campaign's ruleset over, also again for what is missing: an
   * import of the newest official version, without one of the content as it is now (no file), checked
   * and confirmed like a package, its copies released to players. 409 `noOfficialContent` when the
   * ruleset has none.
   */
  async startOfficial(
    input: { rulesetId: string; hasCurrent: () => Promise<boolean> },
    startImport: (file: { storageKey: string; sizeBytes: number; fileName: string; officialReleaseId: string | null }) => Promise<CampaignImportRow>,
  ): Promise<CampaignImportRow> {
    const release = await this.latestRelease(this.db, input.rulesetId);

    if (!release && !(await input.hasCurrent())) {
      throw new ConflictError("The ruleset has no official content", { reason: "noOfficialContent" });
    }
    const [ruleset] = await this.rulesets.listSummaries(this.db, { ids: [input.rulesetId] });
    const name = ruleset?.name ?? "official";

    return startImport({
      storageKey: release?.storageKey ?? "",
      sizeBytes: release?.sizeBytes ?? 1,
      fileName: release ? `${name} ${release.label}` : name,
      officialReleaseId: release?.id ?? null,
    });
  }

  /**
   * The check of an update: every entry compared with the version the campaign holds (`NEW`,
   * `CHANGED` with the fields that changed, or `UNCHANGED`) and with the campaign's own changes to
   * its copy since the package wrote it, with the action suggested (new ones created, changed ones
   * updated unless changed here too, the rest left); copies of entries the new version dropped.
   */
  async describeUpdate(row: CampaignImportRow, archive: ImportArchive, preview: ImportPreview): Promise<ImportPreview> {
    const install = row.updateInstallId && row.campaignId ? await this.repository.findInstall(this.db, row.campaignId, row.updateInstallId) : null;

    if (!install) return preview;
    const source = (await this.describe([install])).get(install.id) as DescribedSource;
    const target = await this.versionOf(install.sourceKind, row.officialReleaseId ?? row.packageVersionId);
    const files = this.updateFiles();
    const before = source.installed?.storageKey
      ? await openImportArchive(this.storage, source.installed.storageKey, "application/zip", this.isDataFile)
      : null;

    try {
      const old = before ? recordsOf(before, files) : null;
      const now = recordsOf(archive, files);
      const nowByKey = new Map([...now.records.values()].map((entry) => [entry.key, entry]));
      const copyIds = preview.entries.flatMap((entry) => (entry.match?.by === "ORIGIN" ? [entry.match.assetId] : []));
      const copies = await this.repository.findCopies(this.db, copyIds);
      const local = await this.history.assetFieldsChangedAfter(
        this.db,
        new Map(copies.flatMap((copy) => (copy.syncedSeq === null ? [] : [[copy.assetId, copy.syncedSeq] as const]))),
      );

      const entries = preview.entries.map((entry): ImportPreviewEntry => {
        if (entry.status === "NEW") {
          return { ...entry, suggested: "CREATE", update: { change: "NEW", sourceFields: [], localChanges: [] } };
        }
        // Only the same name: no copy of the package, so nothing to compare.
        if (entry.match?.by !== "ORIGIN") return { ...entry, suggested: "SKIP" };
        const is = nowByKey.get(entry.key);
        const was = is ? old?.records.get(is.origin) : undefined;
        const sourceFields = was && is && old ? changedFields(sameIds(was.record, old.ids), sameIds(is.record, now.ids)) : null;
        const change: UpdateChange = sourceFields && sourceFields.length === 0 ? "UNCHANGED" : "CHANGED";
        const localChanges = local.get(entry.match.assetId) ?? [];

        return {
          ...entry,
          suggested: change === "CHANGED" && localChanges.length === 0 ? "OVERWRITE" : "SKIP",
          update: { change, sourceFields, localChanges },
        };
      });

      return {
        ...preview,
        entries,
        dropped: old && row.campaignId ? await this.droppedCopies(row.campaignId, install.id, old.records, now.records) : [],
        update: { installId: install.id, from: source.installed?.label ?? null, to: target?.label ?? "" },
      };
    } finally {
      await before?.close();
    }
  }

  /** Copies of the package whose entry the new version no longer holds. */
  private async droppedCopies(
    campaignId: string,
    installId: string,
    old: Map<string, VersionRecord>,
    now: Map<string, VersionRecord>,
  ): Promise<{ assetId: string; name: string; file: string }[]> {
    const gone = [...old].filter(([origin]) => !now.has(origin));
    const fileOf = new Map(gone.map(([origin, entry]) => [origin, entry.file]));
    const copies = (await this.importsRepository.findByOrigins(this.db, campaignId, [...fileOf.keys()]));
    const belonging = new Set(
      (await this.repository.findCopies(this.db, copies.map((copy) => copy.assetId)))
        .filter((copy) => copy.installId === installId)
        .map((copy) => copy.assetId),
    );
    const assets = await this.imports.parts().content.findMany([...belonging], this.db);

    return copies
      .filter((copy) => belonging.has(copy.assetId) && assets.has(copy.assetId))
      .map((copy) => ({ assetId: copy.assetId, name: assets.get(copy.assetId)?.title ?? "", file: fileOf.get(copy.originAssetId) ?? "" }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * Where the readable ones of these assets came from: the package and the version they were last
   * written in, and (`withChanges`: game masters, editors) whether the campaign changed them since.
   */
  async origins(context: RequestContext, campaignId: string, assetIds: readonly string[], withChanges: boolean) {
    const readable = await this.imports.parts().content.readableAmong(context, assetIds, this.db);

    return this.originsOfReadable(campaignId, [...readable], withChanges);
  }

  /** `origins` of assets the caller already knows to be readable for whom it answers. */
  async originsOfReadable(campaignId: string, assetIds: readonly string[], withChanges: boolean) {
    const copies = (await this.repository.findCopies(this.db, [...assetIds])).filter(
      (copy) => copy.installId && copy.campaignId === campaignId,
    );
    const installs = await this.repository.findInstalls(this.db, copies.map((copy) => copy.installId as string));
    const described = await this.describe(installs);
    const installOf = new Map(installs.map((install) => [install.id, install]));
    const changed = withChanges
      ? await this.history.assetFieldsChangedAfter(
        this.db,
        new Map(copies.flatMap((copy) => (copy.syncedSeq === null ? [] : [[copy.assetId, copy.syncedSeq] as const]))),
      )
      : null;

    return copies.flatMap((copy) => {
      const install = installOf.get(copy.installId as string);
      const source = install ? described.get(install.id) : undefined;

      if (!install || !source) return [];
      return [{
        assetId: copy.assetId,
        source: { kind: install.sourceKind, id: install.sourceId, title: source.title, library: source.library, official: source.official },
        versionLabel: source.installed?.label ?? null,
        changed: changed ? changed.has(copy.assetId) : null,
      }];
    });
  }

  /**
   * Offers a new version to every campaign holding an older one of its package: a letter to the
   * campaign's game master with push and mail as they chose (`marketplace`). One letter per event
   * and campaign, so a repeated job sends nothing twice; archived campaigns are left out.
   */
  async offer(event: ContentVersionReleasedEvent): Promise<void> {
    const { sourceKind, sourceId, versionId } = event.payload;
    const version = await this.versionOf(sourceKind, versionId);

    if (!version) return;
    const installs = (await this.repository.listInstallsOfSource(this.db, sourceKind, sourceId)).filter(
      (install) => install.versionId !== versionId,
    );
    const described = await this.describe(installs);
    const changesSince = this.changeCounter(version.storageKey);
    let offered = 0;

    for (const install of installs) {
      const source = described.get(install.id);

      // An approval taken back lists an older version again: nothing to offer to newer holders.
      if (!source || (source.installed && source.installed.at >= version.at)) continue;
      const campaign = await this.campaigns.messageFactsOf(install.campaignId);

      if (!campaign || campaign.archived) continue;
      const recipient = await this.users.recipientOf(campaign.ownerUserId);

      if (!recipient || recipient.status !== "ACTIVE") continue;
      const input = {
        official: sourceKind === "OFFICIAL",
        campaignName: campaign.name,
        sourceTitle: source.title,
        versionLabel: version.label,
        note: version.note,
        url: `${this.email.frontendOrigin}/k/${toShortId(install.campaignId)}-${campaign.slug}/${UPDATES_PATH}`,
      };
      const delivered = await this.notifications.deliver({
        userId: campaign.ownerUserId,
        campaignId: install.campaignId,
        kind: "CONTENT_UPDATE",
        messageKey: input.official ? "notifications.letters.contentUpdateOfficial" : "notifications.letters.contentUpdatePackage",
        params: {
          campaignName: input.campaignName,
          sourceTitle: input.sourceTitle,
          versionLabel: input.versionLabel,
          note: version.note,
          installedLabel: source.installed?.label ?? null,
          ...(await changesSince(source.installed?.storageKey ?? null)),
        },
        subjectId: install.id,
        sourceEventId: nameBasedUuid(event.id, install.campaignId),
        push: (locale) => contentUpdatePush({ ...input, locale }),
      });

      offered += 1;
      // A repeat of a delivered letter: its mail went out with it.
      if (!delivered || !this.email.port || !recipient.emailVerified || !recipient.channels.marketplace.email) continue;
      const message = renderContentUpdateEmail({ ...input, locale: recipient.audience.locale, siteOrigin: this.email.frontendOrigin });

      try {
        await this.email.port.send({ purpose: "contentUpdate.offered", to: recipient.email, subject: message.subject, text: message.text, html: message.html });
      } catch (error) {
        // The letter is in the app; the mail port logged `email.failed` already.
        reportErrorInContext(error, "Could not mail an update offer", { task: "import-export.offer", campaignId: install.campaignId });
      }
    }
    logEvent(LOG_EVENTS.contentUpdate.offered, { sourceKind, sourceId, versionId, campaigns: offered });
  }

  /**
   * Counts what the new version's file brings against a version held: entries added, changed and no
   * longer there, all null when a file is missing or can't be read (the letter then only names the
   * version). Every held version is compared once, however many campaigns hold it.
   */
  private changeCounter(storageKey: string | null): (heldKey: string | null) => Promise<ChangeCounts> {
    const counted = new Map<string, Promise<ChangeCounts>>();
    const files = this.updateFiles();
    const read = async (key: string) => {
      const archive = await openImportArchive(this.storage, key, "application/zip", this.isDataFile);
      try {
        return recordsOf(archive, files);
      } finally {
        await archive.close();
      }
    };
    const count = async (key: string, heldKey: string): Promise<ChangeCounts> => {
      try {
        const compared = compareVersions(await read(heldKey), await read(key));
        const of = (change: "NEW" | "CHANGED" | "REMOVED") => compared.entries.filter((entry) => entry.change === change).length;

        return { added: of("NEW"), changed: of("CHANGED"), removed: of("REMOVED") };
      } catch (error) {
        reportErrorInContext(error, "Could not compare two versions for an update offer", { task: "import-export.offer" });
        return NO_COUNTS;
      }
    };

    return async (heldKey) => {
      if (!storageKey || !heldKey) return NO_COUNTS;
      const known = counted.get(heldKey) ?? count(storageKey, heldKey);

      counted.set(heldKey, known);
      return known;
    };
  }

  /** Title, version held and newest version of each install's package. */
  private async describe(installs: readonly ContentInstallRow[]): Promise<Map<string, DescribedSource>> {
    const result = new Map<string, DescribedSource>();
    const official = installs.filter((install) => install.sourceKind === "OFFICIAL");
    const packages = installs.filter((install) => install.sourceKind === "PACKAGE");

    if (official.length > 0) {
      const rulesetIds = official.map((install) => install.sourceId);
      const names = new Map((await this.rulesets.listSummaries(this.db, { ids: rulesetIds })).map((ruleset) => [ruleset.id, ruleset.name]));
      const latest = await this.repository.findLatestReady(this.db, rulesetIds);

      for (const install of official) {
        const held = install.versionId ? await this.repository.findRelease(this.db, install.versionId) : null;
        const newest = latest.get(install.sourceId);

        result.set(install.id, {
          title: names.get(install.sourceId) ?? "",
          library: false,
          official: true,
          installed: held ? releaseInfo(held) : null,
          latest: newest ? releaseInfo(newest) : null,
        });
      }
    }
    if (packages.length > 0) {
      const listed = this.packageSource ? await this.packageSource.listed(this.db, packages.map((install) => install.sourceId)) : new Map();

      for (const install of packages) {
        const held = install.versionId ? await this.versionOf("PACKAGE", install.versionId) : null;
        const newest = listed.get(install.sourceId) ?? null;

        result.set(install.id, {
          title: newest?.title ?? held?.title ?? "",
          library: (newest ?? held)?.library ?? false,
          official: (newest ?? held)?.official ?? false,
          installed: held,
          latest: newest,
        });
      }
    }

    return result;
  }

  private async versionOf(kind: SourceKind, versionId: string | null): Promise<VersionInfo | null> {
    if (!versionId) return null;
    if (kind === "OFFICIAL") {
      const release = await this.repository.findRelease(this.db, versionId);

      return release ? releaseInfo(release) : null;
    }

    return (await this.packageSource?.version(this.db, versionId)) ?? null;
  }
}

function releaseInfo(release: OfficialReleaseRow): VersionInfo {
  return {
    versionId: release.id,
    library: false,
    official: true,
    title: "",
    label: release.label,
    note: release.note,
    storageKey: release.status === "READY" ? release.storageKey : null,
    sizeBytes: release.sizeBytes,
    at: release.readyAt ?? release.createdAt,
  };
}

/** The newest version when it is newer than the one held (official content copied before any release holds none). */
function availableOf(install: ContentInstallRow, source: DescribedSource) {
  const latest = source.latest;

  if (!latest || latest.versionId === install.versionId) return null;
  if (source.installed && source.installed.at >= latest.at) return null;
  return { versionId: latest.versionId, label: latest.label, note: latest.note, releasedAt: latest.at };
}

/** The records of these kinds in a file, by their asset id. */
/** Records as a JSON file would bring them, in the shape an import reads. */
function archiveOf(data: ReadonlyMap<string, ExportRecord[]>): ImportArchive {
  return {
    files: new Map([...data].map(([name, records]) => [name, JSON.parse(JSON.stringify(records)) as ImportRecord[]])),
    campaign: null,
    systemReferences: [],
    media: () => null,
    mediaPaths: () => [],
    close: async () => {},
  };
}

function nameOf(record: ImportRecord): string {
  const asset = record.asset;

  return isRecord(asset) && typeof asset.title === "string" ? asset.title : "";
}

/** A record of a version file, under the id the copies note as their origin. */
type VersionRecord = { file: string; key: string; origin: string; record: ImportRecord };

/**
 * The content records of a version file by origin (a version built from a workbench names the
 * workbench's content, which remembers the official content it came from), and every id of the
 * file that names such a record mapped to that origin, so two versions compare alike.
 */
function recordsOf(
  archive: ImportArchive,
  files: ReadonlySet<string>,
): { records: Map<string, VersionRecord>; ids: Map<string, string> } {
  const records = new Map<string, VersionRecord>();
  const ids = new Map<string, string>();

  for (const [file, list] of archive.files) {
    if (!files.has(file)) continue;
    for (const record of list) {
      if (typeof record.assetId !== "string") continue;
      const origin = originOf(record.assetId, record);

      records.set(origin, { file, key: record.assetId, origin, record });
      ids.set(record.assetId, origin);
      if (typeof record.id === "string") ids.set(record.id, `row:${origin}`);
    }
  }

  return { records, ids };
}

/** Where a record came from first (its origin when imported before), as copies note it. */
export function originOf(key: string, record: ImportRecord): string {
  return typeof record.origin === "string" ? record.origin : key;
}

type VersionChange = { file: string; assetId: string | null; name: string; change: "NEW" | "CHANGED" | "REMOVED"; fields: string[] };

/** How many entries a version adds, changes and drops; null when it can't be told. */
type ChangeCounts = { added: number | null; changed: number | null; removed: number | null };
const NO_COUNTS: ChangeCounts = { added: null, changed: null, removed: null };

/** The entries two versions differ in (everything is new without an old one), and how many stay as they were. */
function compareVersions(old: ReturnType<typeof recordsOf> | null, now: ReturnType<typeof recordsOf>): { entries: VersionChange[]; unchanged: number } {
  const entries: VersionChange[] = [];
  let unchanged = 0;

  for (const entry of now.records.values()) {
    const was = old?.records.get(entry.origin);

    if (!was || !old) {
      entries.push({ file: entry.file, assetId: entry.key, name: nameOf(entry.record), change: "NEW", fields: [] });
      continue;
    }
    const fields = changedFields(sameIds(was.record, old.ids), sameIds(entry.record, now.ids));

    if (fields.length === 0) unchanged += 1;
    else entries.push({ file: entry.file, assetId: entry.key, name: nameOf(entry.record), change: "CHANGED", fields });
  }
  for (const [origin, entry] of old?.records ?? []) {
    if (!now.records.has(origin)) entries.push({ file: entry.file, assetId: null, name: nameOf(entry.record), change: "REMOVED", fields: [] });
  }

  return { entries, unchanged };
}

/** The record with every id naming content of its file replaced by that content's origin. */
function sameIds(value: unknown, ids: ReadonlyMap<string, string>): ImportRecord {
  const map = (item: unknown): unknown => {
    if (typeof item === "string") return ids.get(item) ?? item;
    if (Array.isArray(item)) return item.map(map);
    if (item && typeof item === "object") return Object.fromEntries(Object.entries(item).map(([key, inner]) => [key, map(inner)]));
    return item;
  };

  return map(value) as ImportRecord;
}

/** The top-level parts of a record that differ between two versions of it. */
/** Fields whose value differs; the asset part (name, summary, tags …) counts by its own fields, as the history names them. */
function changedFields(before: ImportRecord, after: ImportRecord): string[] {
  const changed = new Set<string>();
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (COMPARE_IGNORED.has(key) || stable(before[key]) === stable(after[key])) continue;
    const was = before[key];
    const is = after[key];
    if (key === "asset" && isRecord(was) && isRecord(is)) {
      for (const field of changedFields(was, is)) changed.add(field);
    } else {
      changed.add(key);
    }
  }
  return [...changed].sort();
}

function isRecord(value: unknown): value is ImportRecord {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stable((value as Record<string, unknown>)[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}
