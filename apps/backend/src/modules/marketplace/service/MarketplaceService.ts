import { randomUUID } from "node:crypto";
import type { Readable } from "node:stream";

import { lockForKey } from "#core/db/advisoryLock";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import type { EntitlementsPort } from "#core/entitlements/index";
import { ConflictError } from "#core/error/http/ConflictError";
import { NotFoundError } from "#core/error/http/NotFoundError";
import type { EventBus } from "#core/events/EventBus";
import { decodeNumberCursor, decodeStringCursor, encodePaginationCursor } from "#core/http/listResponse";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import { reportErrorInContext } from "#core/log/reportError";
import type { RealtimeBroker } from "#core/realtime/broker";
import { API_BASE_PATH } from "#core/config/constants";
import { downloadUrlWindow } from "#core/storage/downloadWindow";
import { StorageError } from "#core/storage/errors";
import { LinkSigner } from "#core/storage/linkSigner";
import type { StoragePort } from "#core/storage/port";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { ImportExportModuleDependencies } from "#src/modules/import-export/index";
import type { MediaModuleDependencies } from "#src/modules/media/index";
import type { CreateMarketplacePackageDto } from "#src/modules/marketplace/domain/dto/CreateMarketplacePackageDto";
import type { RequestMarketplacePackageListQueryDto } from "#src/modules/marketplace/domain/dto/RequestMarketplacePackageDto";
import type {
  MarketplacePackageRow,
  MarketplacePackageVersionRow,
  MarketplaceReportRow,
} from "#src/modules/marketplace/domain/entities/MarketplaceTables";
import type { ListedPackage, MarketplaceRepository } from "#src/modules/marketplace/domain/repository/MarketplaceRepository";
import type { MarketplaceNews } from "#src/modules/marketplace/email/MarketplaceMessages";
import {
  MARKETPLACE_PACKAGE_DECIDED_EVENT,
  MARKETPLACE_VERSION_SUBMITTED_EVENT,
  type MarketplacePackageDecidedEvent,
  type MarketplaceVersionSubmittedEvent,
} from "#src/modules/marketplace/events/MarketplaceEvents";
import type { RulesetModuleDependencies } from "#src/modules/ruleset/index";

const PACKAGES = "marketplace.packages";

type PackageImports = ImportExportModuleDependencies["packages"];
type ContentUpdates = ImportExportModuleDependencies["updates"];

/** A cover a browser loads by itself, valid for at least `expiresInSeconds`. */
export type CoverLink = { url: string; expiresInSeconds: number };

/**
 * The marketplace: authors submit versions of packages built from their campaign (a frozen file
 * in the export format), maintainers approve or reject them, others browse the approved ones and
 * adopt them as an import. A package shows the listing of its newest approved version; a version
 * under review or rejected never changes what others see.
 */
export class MarketplaceService {
  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: MarketplaceRepository,
    private readonly packages: PackageImports,
    private readonly updates: ContentUpdates,
    private readonly campaigns: CampaignsModuleDependencies["service"],
    private readonly rulesets: RulesetModuleDependencies["service"],
    private readonly entitlements: EntitlementsPort,
    private readonly storage: StoragePort,
    private readonly realtime: RealtimeBroker,
    private readonly eventBus: EventBus,
    private readonly media: MediaModuleDependencies["service"],
    private readonly downloadUrlTtlSeconds: number,
    private readonly linkSigner: LinkSigner = new LinkSigner(),
  ) {}

  /** Tells campaigns' updates how the versions of packages are found. */
  registerUpdateSource(): void {
    this.updates.registerPackageSource({
      listed: async (db, packageIds) =>
        new Map(
          (await this.repository.listListedVersions(db, packageIds)).map(({ version, visibility }) => [
            version.packageId,
            versionInfo(version, visibility),
          ]),
        ),
      version: async (db, versionId) => {
        const version = await this.repository.findVersion(db, versionId);
        const row = version ? await this.repository.findPackage(db, version.packageId) : null;

        return version && row ? versionInfo(version, row.visibility) : null;
      },
    });
  }

  /** Reports the author's packages (library entries included) for the plan page. */
  registerUsage(): void {
    this.entitlements.registerUsage(PACKAGES, async (accountId) => ({
      used: await this.repository.countPublished(this.db, accountId),
    }));
  }

  async limitOf(accountId: string): Promise<{ used: number; limit: number }> {
    return {
      used: await this.repository.countPublished(this.db, accountId),
      limit: (await this.entitlements.forAccount(accountId))[PACKAGES],
    };
  }

  selection(campaignId: string, actorId: string, assetIds: readonly string[]) {
    return this.packages.selection(this.db, campaignId, actorId, assetIds);
  }

  /**
   * Submits a version: a new package (within the plan's limit, 409 `packageLimit`; library entries
   * count too) or a new version of an own one (404 for others' packages; 409 `kindChanged`,
   * `visibilityChanged`, `versionPending` while one is built or reviewed, `labelTaken`). Content that can't go along is 409
   * `contentUnavailable` with its `assetIds`. A withdrawn package comes back with it (counting
   * against the limit again). The worker builds the file (`build`).
   */
  async submit(
    actorId: string,
    campaignId: string,
    command: CreateMarketplacePackageDto,
    now: Date,
  ): Promise<{ package: MarketplacePackageRow; version: MarketplacePackageVersionRow }> {
    const limit = (await this.entitlements.forAccount(actorId))[PACKAGES];
    const ruleset = await this.rulesetOf(campaignId);

    const pictureKey = command.coverMediaId ? await this.media.displayVariantKey(campaignId, command.coverMediaId) : null;

    if (command.coverMediaId && !pictureKey) {
      throw new ConflictError("The cover must be a ready picture of the campaign", { reason: "coverUnavailable" });
    }
    if (command.kind === "CONTENT") {
      const selection = await this.selection(campaignId, actorId, command.assetIds);

      if (selection.refused.length > 0) {
        throw new ConflictError("Content can't go into a package", { reason: "contentUnavailable", assetIds: selection.refused });
      }
    }

    const result = await this.transactionManager.inTransaction(async (tx) => {
      let row: MarketplacePackageRow;

      if (command.packageId) {
        const found = await this.repository.findPackage(tx, command.packageId, true);

        if (!found || found.authorId !== actorId) throw new NotFoundError("Package not found");
        if (found.kind !== command.kind) throw new ConflictError("A package keeps its kind", { reason: "kindChanged" });
        if (command.visibility && found.visibility !== command.visibility) {
          throw new ConflictError("A package keeps its visibility", { reason: "visibilityChanged" });
        }
        if (await this.repository.findOpenVersion(tx, found.id)) {
          throw new ConflictError("A version of this package is under review", { reason: "versionPending" });
        }
        if (await this.repository.findLabel(tx, found.id, command.label)) {
          throw new ConflictError("The package has a version of this name", { reason: "labelTaken" });
        }
        if (found.withdrawnAt) {
          await this.assertRoom(tx, actorId, limit);
          row = (await this.repository.updatePackage(tx, found.id, { withdrawnAt: null })) as MarketplacePackageRow;
        } else {
          row = found;
        }
      } else {
        await this.assertRoom(tx, actorId, limit);
        row = await this.repository.createPackage(tx, {
          kind: command.kind,
          visibility: command.visibility ?? "PUBLIC",
          authorId: actorId,
          sourceCampaignId: campaignId,
          title: command.title,
          summary: command.summary,
          language: command.language,
          tags: command.tags,
          editionYear: ruleset.editionYear,
          createdAt: now,
        });
      }

      const coverSourceKey =
        command.coverMediaId === undefined && command.packageId
          ? await this.repository.findNewestCoverKey(tx, row.id)
          : pictureKey;
      const version = await this.repository.createVersion(tx, {
        packageId: row.id,
        coverSourceKey,
        label: command.label,
        changelog: command.changelog ?? null,
        title: command.title,
        summary: command.summary,
        description: command.description,
        language: command.language,
        tags: [...new Set(command.tags)],
        assetIds: [...new Set(command.assetIds)],
        sourceCampaignId: campaignId,
        rulesetCode: ruleset.code,
        editionYear: ruleset.editionYear,
        status: "BUILDING",
        submittedBy: actorId,
        submittedAt: now,
      });
      const event: MarketplaceVersionSubmittedEvent = {
        id: randomUUID(),
        name: MARKETPLACE_VERSION_SUBMITTED_EVENT,
        occurredAt: now,
        campaignId,
        actorId,
        payload: { versionId: version.id },
      };

      await this.eventBus.record(tx, [event]);
      return { package: row, version };
    });

    logEvent(
      LOG_EVENTS.marketplace.submitted,
      {
        id: result.package.id,
        versionId: result.version.id,
        kind: result.package.kind,
        visibility: result.package.visibility,
        assets: result.version.assetIds.length,
      },
      { campaignId },
    );
    this.announce(actorId);
    return result;
  }

  private async assertRoom(tx: AppDatabase, actorId: string, limit: number): Promise<void> {
    await lockForKey(tx, `marketplace:packages:${actorId}`);
    if ((await this.repository.countPublished(tx, actorId)) >= limit) {
      throw new ConflictError("Package limit reached", { reason: "packageLimit", limit });
    }
  }

  private async rulesetOf(campaignId: string): Promise<{ code: string; editionYear: number; name: string; description: string | null }> {
    const campaign = await this.campaigns.findExportedCampaign(this.db, campaignId);

    if (!campaign) throw new NotFoundError("Campaign not found");
    const { ruleset } = await this.rulesets.loadAggregate(this.db, campaign.rulesetId);

    return { code: ruleset.code, editionYear: ruleset.editionYear, name: campaign.name, description: campaign.description };
  }

  /**
   * Builds a submitted version's file in the worker; a version no longer being built is left
   * alone, so a repeated job does nothing. A public version then waits for review; a library
   * version is approved at once and offered to the campaigns holding an older one. A failure is
   * the version's state (`FAILED`), reported.
   */
  async build(versionId: string): Promise<void> {
    const version = await this.repository.findVersion(this.db, versionId);

    if (!version || version.status !== "BUILDING") return;
    const row = await this.repository.findPackage(this.db, version.packageId);

    if (!row) return;
    const key = `marketplace/${row.id}/${version.id}.zip`;
    const coverKey = `marketplace/${row.id}/${version.id}-cover.webp`;
    const startedAt = Date.now();

    if (!version.sourceCampaignId) {
      await this.failBuild(row, version, "campaignGone");
      return;
    }
    try {
      const campaign = await this.rulesetOf(version.sourceCampaignId);
      const built = await this.packages.build({
        db: this.db,
        campaignId: version.sourceCampaignId,
        actorId: version.submittedBy ?? row.authorId,
        kind: row.kind,
        assetIds: version.assetIds,
        key,
        campaign: {
          name: campaign.name,
          description: campaign.description,
          ruleset: { code: campaign.code, editionYear: campaign.editionYear },
        },
        builtAt: new Date(),
      });
      const cover = version.coverSourceKey ? await this.copyCover(version.coverSourceKey, coverKey) : null;
      const library = row.visibility === "PRIVATE";
      const builtAt = new Date();
      const done = await this.transactionManager.inTransaction(async (tx) => {
        const updated = await this.repository.updateVersion(tx, version.id, "BUILDING", {
          status: library ? "APPROVED" : "IN_REVIEW",
          storageKey: key,
          coverKey: cover,
          sizeBytes: built.sizeBytes,
          counts: built.counts,
          contents: built.contents,
          builtAt,
          reviewedAt: library ? builtAt : null,
        });

        if (updated && library) {
          await this.listVersion(tx, row.id, updated, builtAt);
          await this.updates.announce(tx, { sourceKind: "PACKAGE", sourceId: row.id, versionId: updated.id, at: updated.submittedAt });
        }
        return updated;
      });

      if (!done) {
        await this.removeObject(key);
        if (cover) await this.removeObject(cover);
        return;
      }
      logEvent(LOG_EVENTS.marketplace.built, {
        id: row.id,
        versionId: version.id,
        records: Object.values(built.counts).reduce((sum, value) => sum + value, 0),
        sizeBytes: built.sizeBytes,
        durationMs: Date.now() - startedAt,
      });
      this.announce(row.authorId);
    } catch (error) {
      await this.removeObject(key);
      await this.removeObject(coverKey);
      if (error instanceof NotFoundError) {
        await this.failBuild(row, version, "campaignGone");
        return;
      }
      await this.failBuild(row, version, error instanceof StorageError ? "storage" : "unexpected");
      reportErrorInContext(error, "Building a marketplace package failed", { task: "marketplace.build" });
    }
  }

  /** Copies the cover into the version's own key; a picture gone meanwhile leaves the version without one. */
  private async copyCover(sourceKey: string, key: string): Promise<string | null> {
    if (!(await this.storage.exists(sourceKey))) return null;
    await this.storage.put({ key, stream: await this.storage.getStream(sourceKey), contentType: "image/webp" });
    return key;
  }

  /**
   * Links a browser loads covers from without a session: the signed storage link, or without one
   * a signed link to `GET /marketplace/covers/:token`. Keyed by version id; versions without cover
   * are left out.
   */
  async coverLinks(versions: readonly { id: string; coverKey: string | null }[]): Promise<Map<string, CoverLink>> {
    const { expiresAt } = downloadUrlWindow(this.downloadUrlTtlSeconds);
    const expiresInSeconds = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
    const links = new Map<string, CoverLink>();

    for (const version of versions) {
      if (!version.coverKey) continue;
      const url = this.storage.supportsDirectDownload
        ? await this.storage.createDownloadUrl(version.coverKey, this.downloadUrlTtlSeconds, {
            contentType: "image/webp",
            cacheControl: `private, max-age=${this.downloadUrlTtlSeconds}`,
          })
        : `${API_BASE_PATH}/marketplace/covers/${this.linkSigner.sign({ id: version.id, tag: 0, expiresAt: expiresAt.getTime() })}`;

      links.set(version.id, { url, expiresInSeconds });
    }
    return links;
  }

  /** The cover behind a link of `coverLinks`; a damaged or expired link, or a cover gone, is a 404. */
  async openCover(token: string): Promise<Readable> {
    const signed = this.linkSigner.verify(token);
    const version = signed ? await this.repository.findVersion(this.db, signed.id) : null;

    if (!version?.coverKey || !(await this.storage.exists(version.coverKey))) throw new NotFoundError("Cover not found");
    return this.storage.getStream(version.coverKey);
  }

  private async failBuild(row: MarketplacePackageRow, version: MarketplacePackageVersionRow, failure: string): Promise<void> {
    await this.repository.updateVersion(this.db, version.id, "BUILDING", { status: "FAILED", failure });
    logEvent(LOG_EVENTS.marketplace.buildFailed, { id: row.id, versionId: version.id, failure });
    this.announce(row.authorId);
  }

  /** Lists packages others find, one page in the order asked for. */
  async list(query: RequestMarketplacePackageListQueryDto): Promise<{ rows: ListedPackage[]; nextCursor: string | null }> {
    const after = query.cursor
      ? query.sort === "popular"
        ? decodeNumberCursor(query.cursor)
        : decodeStringCursor(query.cursor)
      : undefined;
    const rows = await this.repository.listListed(this.db, {
      q: query.q,
      kinds: query.kind,
      languages: query.language,
      editionYear: query.editionYear,
      tag: query.tag,
      sort: query.sort,
      after,
      limit: query.limit + 1,
    });
    const page = rows.slice(0, query.limit);
    const last = page.at(-1);
    const nextCursor =
      rows.length > query.limit && last
        ? encodePaginationCursor({ sortValue: this.repository.sortValueOf(last, query.sort), id: last.id })
        : null;

    return { rows: page, nextCursor };
  }

  /** A listed package with its versions and what the viewer did with it; 404 for packages others can't see. */
  async get(packageId: string, actorId: string) {
    const row = await this.repository.findListed(this.db, packageId, actorId);

    if (!row?.listedVersionId) throw new NotFoundError("Package not found");
    const versions = await this.repository.listVersions(this.db, [row.id]);
    const listed = versions.find((version) => version.id === row.listedVersionId) as MarketplacePackageVersionRow;

    return {
      row,
      listed,
      approved: versions.filter((version) => version.status === "APPROVED"),
      viewer: {
        own: row.authorId === actorId,
        adopted: await this.repository.hasAdopted(this.db, row.id, actorId),
        reported: await this.repository.hasReported(this.db, row.id, actorId),
      },
    };
  }

  /** The author's packages with every version. */
  async listOwn(actorId: string) {
    const rows = await this.repository.listOwn(this.db, actorId);
    const versions = await this.repository.listVersions(this.db, rows.map((row) => row.id));

    return rows.map((row) => ({ row, versions: versions.filter((version) => version.packageId === row.id) }));
  }

  /** Takes an own package out of the marketplace (idempotent); a new version brings it back. */
  async withdraw(packageId: string, actorId: string, now: Date): Promise<void> {
    const row = await this.repository.findPackage(this.db, packageId);

    if (!row || row.authorId !== actorId) throw new NotFoundError("Package not found");
    if (row.withdrawnAt) return;
    await this.repository.updatePackage(this.db, row.id, { withdrawnAt: now });
    logEvent(LOG_EVENTS.marketplace.withdrawn, { id: row.id });
    this.announce(actorId);
  }

  /** Reports a listed package (409 `ownPackage` for the author's own, `alreadyReported` once more). */
  async report(packageId: string, actorId: string, input: { reason: MarketplaceReportRow["reason"]; text?: string | undefined }, now: Date) {
    const row = await this.repository.findListed(this.db, packageId, actorId);

    if (!row) throw new NotFoundError("Package not found");
    if (row.authorId === actorId) throw new ConflictError("Own packages aren't reported", { reason: "ownPackage" });
    const report = await this.repository.createReport(this.db, {
      packageId: row.id,
      reporterId: actorId,
      reason: input.reason,
      text: input.text || null,
      createdAt: now,
    });

    if (!report) throw new ConflictError("The package was reported before", { reason: "alreadyReported" });
    logEvent(LOG_EVENTS.marketplace.reported, { id: row.id, reason: input.reason });
  }

  /**
   * Adopts a listed package: a content package into the campaign, a campaign package as a new
   * campaign of the actor (409 `packageKind` the other way round). Starts an import of its listed
   * version, which the worker checks like an uploaded file; the account counts once per package.
   */
  async adopt(input: { packageId: string; actorId: string; campaignId: string | null; now: Date }) {
    const row = await this.repository.findListed(this.db, input.packageId, input.actorId);

    if (!row?.listedVersionId) throw new NotFoundError("Package not found");
    if ((row.kind === "CONTENT") !== Boolean(input.campaignId)) {
      throw new ConflictError("This package is adopted another way", { reason: "packageKind", kind: row.kind });
    }
    const version = await this.repository.findVersion(this.db, row.listedVersionId);

    if (!version?.storageKey) throw new NotFoundError("Package not found");
    const started = await this.packages.startImport({
      campaignId: input.campaignId,
      actorId: input.actorId,
      packageId: row.id,
      packageVersionId: version.id,
      storageKey: version.storageKey,
      sizeBytes: version.sizeBytes ?? 1,
      fileName: `${row.title} ${version.label}.zip`,
      now: input.now,
    });

    if (row.authorId !== input.actorId) {
      await this.repository.recordAdoption(this.db, { packageId: row.id, userId: input.actorId, versionId: version.id });
    }
    logEvent(
      LOG_EVENTS.marketplace.adopted,
      { id: row.id, versionId: version.id, importId: started.id, intoCampaign: Boolean(input.campaignId) },
      { campaignId: input.campaignId },
    );
    return started;
  }

  /** Versions waiting for a decision, oldest first. */
  listInReview() {
    return this.repository.listInReview(this.db);
  }

  /** A package with every version and its reports, for the reviewers. */
  async show(packageId: string) {
    const row = await this.repository.findPackage(this.db, packageId);

    if (!row) throw new NotFoundError("Package not found");
    const versions = await this.repository.listVersions(this.db, [row.id]);
    const reports = (await this.repository.listReports(this.db, true)).filter((report) => report.packageId === row.id);

    return { row, versions, reports };
  }

  /** Approves a version in review: it becomes what others see and adopt. */
  async approve(versionId: string, note: string | null, now: Date): Promise<void> {
    const row = await this.decide(versionId, "IN_REVIEW", "approved", now, async (tx, row, version) => {
      await this.repository.updateVersion(tx, version.id, "IN_REVIEW", { status: "APPROVED", reviewedAt: now, reviewNote: note });
      await this.listVersion(tx, row.id, version, now);
      await this.updates.announce(tx, { sourceKind: "PACKAGE", sourceId: row.id, versionId: version.id, at: version.submittedAt });
    });

    logEvent(LOG_EVENTS.marketplace.reviewed, { id: row.id, versionId, decision: "APPROVED" });
  }

  /** Rejects a version in review with a reason for its author; what others see stays. */
  async reject(versionId: string, reason: string, note: string | null, now: Date): Promise<void> {
    let keys: (string | null)[] = [];
    const row = await this.decide(versionId, "IN_REVIEW", "rejected", now, async (tx, _row, version) => {
      await this.repository.updateVersion(tx, version.id, "IN_REVIEW", {
        status: "REJECTED",
        reviewedAt: now,
        reviewReason: reason,
        reviewNote: note,
        coverKey: null,
      });
      keys = [version.storageKey, version.coverKey];
    });

    for (const key of keys) if (key) await this.removeObject(key);
    logEvent(LOG_EVENTS.marketplace.reviewed, { id: row.id, versionId, decision: "REJECTED" });
  }

  /**
   * Takes an approval back with a reason: others see the approved version before it, or nothing.
   * Its file stays for imports already under way.
   */
  async revoke(versionId: string, reason: string, now: Date): Promise<void> {
    const row = await this.decide(versionId, "APPROVED", "revoked", now, async (tx, row, version) => {
      await this.repository.updateVersion(tx, version.id, "APPROVED", { status: "REJECTED", reviewedAt: now, reviewReason: reason });
      if (row.listedVersionId !== version.id) return;
      const before = await this.repository.findNewestApproved(tx, row.id, version.id);

      if (before) await this.listVersion(tx, row.id, before, before.reviewedAt ?? now);
      else await this.repository.updatePackage(tx, row.id, { listedVersionId: null, listedAt: null });
    });

    logEvent(LOG_EVENTS.marketplace.reviewed, { id: row.id, versionId, decision: "REVOKED" });
  }

  /** Locks a package (hidden from everybody but its author) with a reason, or unlocks it. */
  async setLocked(packageId: string, reason: string | null, now: Date): Promise<void> {
    const locked = reason !== null;
    const row = await this.transactionManager.inTransaction(async (tx) => {
      const found = await this.repository.findPackage(tx, packageId, true);

      if (!found) throw new NotFoundError("Package not found");
      const changed = (await this.repository.updatePackage(tx, found.id, {
        lockedAt: locked ? now : null,
        lockReason: reason,
      })) as MarketplacePackageRow;

      if (locked) await this.recordDecision(tx, changed, null, "locked", now);
      return changed;
    });

    logEvent(LOG_EVENTS.marketplace.locked, { id: row.id, locked });
    this.announce(row.authorId);
  }

  listReports(all: boolean) {
    return this.repository.listReports(this.db, all);
  }

  async resolveReport(reportId: string, now: Date): Promise<void> {
    const report = await this.repository.resolveReport(this.db, reportId, now);

    if (!report) throw new NotFoundError("Open report not found");
    logEvent(LOG_EVENTS.marketplace.reportResolved, { id: report.packageId, reportId });
  }

  /** The package's listing becomes this approved version's. */
  private async listVersion(tx: AppDatabase, packageId: string, version: MarketplacePackageVersionRow, at: Date): Promise<void> {
    await this.repository.updatePackage(tx, packageId, {
      listedVersionId: version.id,
      listedAt: at,
      title: version.title,
      summary: version.summary,
      language: version.language,
      tags: version.tags,
      editionYear: version.editionYear,
    });
  }

  private async decide(
    versionId: string,
    from: MarketplacePackageVersionRow["status"],
    news: MarketplaceNews,
    now: Date,
    apply: (tx: AppDatabase, row: MarketplacePackageRow, version: MarketplacePackageVersionRow) => Promise<void>,
  ): Promise<MarketplacePackageRow> {
    const row = await this.transactionManager.inTransaction(async (tx) => {
      const version = await this.repository.findVersion(tx, versionId);
      const found = version ? await this.repository.findPackage(tx, version.packageId, true) : null;
      // Read again under the package's lock: two decisions about one version wait for each other.
      const current = found ? await this.repository.findVersion(tx, versionId) : null;

      if (!found || !current) throw new NotFoundError("Version not found");
      if (current.status !== from) {
        throw new ConflictError(`The version is ${current.status}, not ${from}`, { reason: "versionStatus", status: current.status });
      }
      await apply(tx, found, current);
      await this.recordDecision(tx, found, current.id, news, now);
      return found;
    });

    this.announce(row.authorId);
    return row;
  }

  private async recordDecision(
    tx: AppDatabase,
    row: MarketplacePackageRow,
    versionId: string | null,
    news: MarketplaceNews,
    now: Date,
  ): Promise<void> {
    const event: MarketplacePackageDecidedEvent = {
      id: randomUUID(),
      name: MARKETPLACE_PACKAGE_DECIDED_EVENT,
      occurredAt: now,
      campaignId: null,
      actorId: null,
      payload: { packageId: row.id, versionId, news },
    };

    await this.eventBus.record(tx, [event]);
  }

  private async removeObject(key: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch (error) {
      // A file left behind costs space only; the next decision or a repair can remove it.
      reportErrorInContext(error, "Could not delete a marketplace package file", { task: "marketplace.removeFile" });
    }
  }

  private announce(userId: string): void {
    this.realtime.invalidate({ kind: "user", userId }, { resource: "marketplace", campaignId: null });
  }
}

function versionInfo(version: MarketplacePackageVersionRow, visibility: MarketplacePackageRow["visibility"]) {
  return {
    packageId: version.packageId,
    library: visibility === "PRIVATE",
    versionId: version.id,
    title: version.title,
    label: version.label,
    note: version.changelog,
    storageKey: version.status === "APPROVED" ? version.storageKey : null,
    sizeBytes: version.sizeBytes,
    at: version.submittedAt,
  };
}
