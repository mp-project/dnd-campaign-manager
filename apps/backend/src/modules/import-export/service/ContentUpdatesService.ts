import { randomUUID } from "node:crypto";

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
};

type VersionInfo = Omit<PackageVersionInfo, "packageId">;

type DescribedSource = { title: string; library: boolean; installed: VersionInfo | null; latest: VersionInfo | null };

/** What an update entry is, compared with the version the campaign holds. */
type UpdateChange = "NEW" | "CHANGED" | "UNCHANGED";

/** Parts of a record that say nothing about its content (pictures aren't brought by an update). */
const COMPARE_IGNORED = new Set(["createdAt", "updatedAt", "origin", "media"]);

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
    /** The official package of a ruleset as it is now (the global rule content fitting it). */
    private readonly officialData: (db: AppDatabase, rulesetId: string) => Promise<Map<string, ExportRecord[]>>,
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
   * Releases a new version of a ruleset's official package (the admin website, through the kernel): freezes the
   * global rule content fitting it as a file, then offers it to campaigns holding an older one.
   * 404 for an unknown ruleset, 409 `labelTaken`, `noOfficialContent`.
   */
  async release(input: { rulesetCode: string; label: string; note: string | null; actorId: string | null }): Promise<OfficialReleaseRow> {
    const [ruleset] = await this.rulesets.listSummaries(this.db, { code: input.rulesetCode });

    if (!ruleset) throw new NotFoundError("Ruleset not found");
    if (await this.repository.findReleaseByLabel(this.db, ruleset.id, input.label)) {
      throw new ConflictError("This label is taken", { reason: "labelTaken" });
    }
    const data = await this.officialData(this.db, ruleset.id);

    if (data.size === 0) throw new ConflictError("The ruleset has no official content", { reason: "noOfficialContent" });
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

  /** Releases of one ruleset (by code) or of all, newest first, for the admin website. */
  async listReleases(rulesetCode: string | null): Promise<(OfficialReleaseRow & { rulesetCode: string })[]> {
    let rulesetId: string | null = null;

    if (rulesetCode) {
      const [ruleset] = await this.rulesets.listSummaries(this.db, { code: rulesetCode });

      if (!ruleset) throw new NotFoundError("Ruleset not found");
      rulesetId = ruleset.id;
    }
    const rows = await this.repository.listReleases(this.db, rulesetId);
    const codes = new Map(
      (await this.rulesets.listSummaries(this.db, { ids: rows.map((row) => row.rulesetId) })).map((ruleset) => [ruleset.id, ruleset.code]),
    );

    return rows.map((row) => ({ ...row, rulesetCode: codes.get(row.rulesetId) ?? "" }));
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

  /** What the campaign took over, each with the version it holds and a newer one when there is. */
  async list(campaignId: string) {
    const installs = await this.repository.listInstalls(this.db, campaignId);
    const described = await this.describe(installs);

    return installs.map((install) => {
      const source = described.get(install.id) as DescribedSource;

      return {
        id: install.id,
        source: { kind: install.sourceKind, id: install.sourceId, title: source.title, library: source.library },
        installed: source.installed ? { versionId: source.installed.versionId, label: source.installed.label } : null,
        available: availableOf(install, source),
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
        const was = old?.get(entry.key);
        const is = now.get(entry.key);
        const sourceFields = was && is ? changedFields(was.record, is.record) : null;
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
        dropped: old && row.campaignId ? await this.droppedCopies(row.campaignId, install.id, old, now) : [],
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
    old: Map<string, { file: string; record: ImportRecord }>,
    now: Map<string, { file: string; record: ImportRecord }>,
  ): Promise<{ assetId: string; name: string; file: string }[]> {
    const gone = [...old].filter(([key]) => !now.has(key));
    const fileOf = new Map(gone.map(([key, entry]) => [originOf(key, entry.record), entry.file]));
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
    const copies = (await this.repository.findCopies(this.db, [...readable])).filter(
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
        source: { kind: install.sourceKind, id: install.sourceId, title: source.title, library: source.library },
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
        params: { campaignName: input.campaignName, sourceTitle: input.sourceTitle, versionLabel: input.versionLabel },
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
function recordsOf(archive: ImportArchive, files: ReadonlySet<string>): Map<string, { file: string; record: ImportRecord }> {
  const result = new Map<string, { file: string; record: ImportRecord }>();

  for (const [file, records] of archive.files) {
    if (!files.has(file)) continue;
    for (const record of records) {
      if (typeof record.assetId === "string") result.set(record.assetId, { file, record });
    }
  }

  return result;
}

/** Where a record came from first (its origin when imported before), as copies note it. */
function originOf(key: string, record: ImportRecord): string {
  return typeof record.origin === "string" ? record.origin : key;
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
