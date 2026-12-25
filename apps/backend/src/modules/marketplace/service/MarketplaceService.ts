import { notifyAdminChange } from "#core/events/adminChanges";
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
import type { AssetType } from "#src/modules/assets/domain/dto/BaseAssetDto";
import type { AssetsModuleDependencies } from "#src/modules/assets/index";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { CampaignImportRow } from "#src/modules/import-export/domain/entities/CampaignImportsTable";
import type { ImportExportModuleDependencies, PackageContents } from "#src/modules/import-export/index";
import type { MediaModuleDependencies } from "#src/modules/media/index";
import type { CreateMarketplacePackageDto } from "#src/modules/marketplace/domain/dto/CreateMarketplacePackageDto";
import type { RequestMarketplacePackageListQueryDto } from "#src/modules/marketplace/domain/dto/RequestMarketplacePackageDto";
import type {
  MarketplacePackageRow,
  MarketplacePackageVersionRow,
  MarketplaceReportRow,
  PackagePicture,
} from "#src/modules/marketplace/domain/entities/MarketplaceTables";
import type { ListedPackage, MarketplaceRepository } from "#src/modules/marketplace/domain/repository/MarketplaceRepository";
import {
  MARKETPLACE_REPORT_RECEIVED_EVENT,
  MARKETPLACE_VERSION_SUBMITTED_EVENT,
  type MarketplaceReportReceivedEvent,
  type MarketplaceVersionSubmittedEvent,
} from "#src/modules/marketplace/events/MarketplaceEvents";
import type { RulesetModuleDependencies } from "#src/modules/ruleset/index";

const PACKAGES = "marketplace.packages";
/** Pictures of the content a version holds, at most per kind (unless the author chose them) and in all. */
const PICTURES_PER_KIND = 12;
const PICTURES_TOTAL = 60;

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
    private readonly accountStorage: MediaModuleDependencies["accountStorage"],
    private readonly assets: AssetsModuleDependencies["service"],
    private readonly downloadUrlTtlSeconds: number,
    private readonly linkSigner: LinkSigner = new LinkSigner(),
  ) {}

  /** Tells campaigns' updates how the versions of packages are found. */
  registerUpdateSource(): void {
    this.updates.registerPackageSource({
      listed: async (db, packageIds) =>
        new Map(
          (await this.repository.listListedVersions(db, packageIds)).map(({ version, visibility, official }) => [
            version.packageId,
            versionInfo(version, { visibility, official }),
          ]),
        ),
      version: async (db, versionId) => {
        const version = await this.repository.findVersion(db, versionId);
        const row = version ? await this.repository.findPackage(db, version.packageId) : null;

        return version && row ? versionInfo(version, row) : null;
      },
      libraryBehind: async (db, packageIds) => {
        const rows = await Promise.all(packageIds.map((id) => this.repository.findPackage(db, id)));
        const entries = rows.filter((row): row is MarketplacePackageRow => row?.visibility === "PRIVATE" && row.sourceCampaignId !== null);
        const versions = await this.repository.listVersions(db, entries.map((row) => row.id));
        const behind = new Set<string>();

        for (const row of entries) {
          const newest = versions
            .filter((version) => version.packageId === row.id && version.status === "APPROVED")
            .sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime())[0];

          if (!newest || newest.assetIds.length === 0 || newest.sourceSequence === null) continue;
          const current = await this.packages.sourceSequence(db, row.sourceCampaignId as string, row.authorId, newest.assetIds);

          if (current > newest.sourceSequence) behind.add(row.id);
        }

        return behind;
      },
    });
  }

  /** Reports the author's published packages (library entries count towards storage) for the plan page. */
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

  /** The account's storage with the library's share, for the library page. */
  async storageOf(accountId: string): Promise<{ usedBytes: number; libraryBytes: number; limitBytes: number }> {
    return {
      usedBytes: await this.accountStorage.findUsage(accountId),
      libraryBytes: await this.repository.sumLibraryBytes(this.db, accountId),
      limitBytes: await this.accountStorage.findLimit(accountId),
    };
  }

  selection(campaignId: string, actorId: string, assetIds: readonly string[]) {
    return this.packages.selection(this.db, campaignId, actorId, assetIds);
  }

  /**
   * Submits a version: a new package (published ones within the plan's limit, 409 `packageLimit`;
   * library entries only need room in the author's storage, 413 `STORAGE_QUOTA_EXCEEDED`) or a new
   * version of an own one (404 for others' packages; 409 `kindChanged`, `visibilityChanged`,
   * `versionPending` while one is built or reviewed, `labelTaken`). Content that can't go along is
   * 409 `contentUnavailable` with its `assetIds`. A withdrawn package comes back with it (counting
   * against the limit again). The worker builds the file (`build`).
   */
  async submit(
    actorId: string,
    campaignId: string,
    command: CreateMarketplacePackageDto,
    now: Date,
    coverKey?: string | null,
  ): Promise<{ package: MarketplacePackageRow; version: MarketplacePackageVersionRow }> {
    const limit = (await this.entitlements.forAccount(actorId))[PACKAGES];
    const storageLimit = await this.accountStorage.findLimit(actorId);
    const ruleset = await this.rulesetOf(campaignId);
    // Official workbenches, campaigns and the official library publish official packages, kept by every administrator.
    const workbench = ruleset.official;

    if (workbench && command.visibility === "PRIVATE") {
      throw new ConflictError("Official content isn't kept in a library", { reason: "visibilityChanged" });
    }

    const pictureKey =
      coverKey !== undefined ? coverKey : command.coverMediaId ? await this.media.displayVariantKey(campaignId, command.coverMediaId) : null;

    if (coverKey === undefined && command.coverMediaId && !pictureKey) {
      throw new ConflictError("The cover must be a ready picture of the campaign", { reason: "coverUnavailable" });
    }
    if (command.kind === "CONTENT") {
      const selection = await this.selection(campaignId, actorId, command.assetIds);

      if (selection.refused.length > 0) {
        throw new ConflictError("Content can't go into a package", { reason: "contentUnavailable", assetIds: selection.refused });
      }
    }

    const editionYear = await this.editionOf(campaignId, actorId, command.kind, command.assetIds);
    const sourceSequence =
      (ruleset.kind === "LIBRARY" || workbench) && command.kind === "CONTENT"
        ? await this.packages.sourceSequence(this.db, campaignId, actorId, command.assetIds)
        : null;
    const result = await this.transactionManager.inTransaction(async (tx) => {
      let row: MarketplacePackageRow;

      if (command.packageId) {
        const found = await this.repository.findPackage(tx, command.packageId, true);

        // Every administrator keeps the packages of an official workbench, from that workbench.
        const maintained = workbench && found?.fromWorkbench && found.sourceCampaignId === campaignId;

        if (!found || (found.authorId !== actorId && !maintained)) throw new NotFoundError("Package not found");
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
          if (!found.official && found.visibility === "PUBLIC") await this.assertRoom(tx, actorId, limit);
          row = (await this.repository.updatePackage(tx, found.id, { withdrawnAt: null })) as MarketplacePackageRow;
        } else {
          row = found;
        }
      } else {
        if (!workbench && command.visibility !== "PRIVATE") await this.assertRoom(tx, actorId, limit);
        row = await this.repository.createPackage(tx, {
          kind: command.kind,
          visibility: command.visibility ?? "PUBLIC",
          official: workbench,
          fromWorkbench: workbench,
          authorId: actorId,
          sourceCampaignId: campaignId,
          title: command.title,
          summary: command.summary,
          language: command.language,
          tags: command.tags,
          editionYear,
          createdAt: now,
        });
      }

      // A library entry's versions count towards the author's storage; their size is known once built.
      if (row.visibility === "PRIVATE") {
        await this.accountStorage.lock(tx, row.authorId);
        await this.accountStorage.assertFits(tx, { accountId: row.authorId, limitBytes: storageLimit, sizeBytes: 0, now });
      }
      const coverSourceKey =
        command.coverMediaId === undefined && command.packageId
          ? await this.repository.findNewestCoverKey(tx, row.id)
          : pictureKey;
      const license = command.license ?? (command.packageId ? await this.repository.findNewestLicense(tx, row.id) : null);
      const translations = Object.fromEntries(
        Object.entries(command.translations ?? (command.packageId ? await this.repository.findNewestTranslations(tx, row.id) : {})).filter(
          ([language]) => language !== command.language,
        ),
      );

      if (row.visibility === "PUBLIC" && !license) {
        throw new ConflictError("A public package states its licence", { reason: "licenseRequired" });
      }
      if (row.visibility === "PUBLIC" && !command.rightsConfirmed) {
        throw new ConflictError("A public version needs the rights confirmed", { reason: "rightsUnconfirmed" });
      }
      const version = await this.repository.createVersion(tx, {
        packageId: row.id,
        license,
        coverSourceKey,
        label: command.label,
        changelog: command.changelog ?? null,
        title: command.title,
        summary: command.summary,
        description: command.description,
        language: command.language,
        translations,
        tags: [...new Set(command.tags)],
        assetIds: [...new Set(command.assetIds)],
        pictureOrder: [...new Set(command.pictureAssetIds ?? [])],
        sourceCampaignId: campaignId,
        rulesetCode: ruleset.code,
        editionYear,
        status: "BUILDING",
        sourceSequence,
        submittedBy: actorId,
        submittedAt: now,
        rightsConfirmedAt: row.visibility === "PUBLIC" ? now : null,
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
      await notifyAdminChange(tx, { resource: "marketplace", packageId: row.id });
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

  /**
   * Official content packages made from content of a workbench or the official library, at once
   * and without review: one package per piece of content (`together` null), titled, described and
   * pictured like it in its own language and its translations, passing over content that has a
   * package of its own there already; or one package of all of it with the texts given. Each takes
   * the label given (the ruleset's newest official version). 404 outside official campaigns.
   */
  async generateOfficial(
    actorId: string,
    input: { campaignId: string; assetIds: readonly string[]; label: string; together: OfficialGroupTexts | null },
    now: Date,
  ): Promise<{ created: { packageId: string; assetIds: string[] }[]; skipped: { assetId: string; packageId: string }[] }> {
    if (!(await this.rulesetOf(input.campaignId)).official) throw new NotFoundError("Campaign not found");
    const assetIds = [...new Set(input.assetIds)];
    const found = [...(await this.assets.findMany(assetIds)).values()].filter((asset) => asset.campaignId === input.campaignId);
    const missing = assetIds.filter((id) => !found.some((asset) => asset.id === id));

    if (missing.length > 0) {
      throw new ConflictError("Content can't go into a package", { reason: "contentUnavailable", assetIds: missing });
    }
    const covers = await this.media.coverVariantKeys(input.campaignId, assetIds);
    const base = { kind: "CONTENT" as const, label: input.label, tags: [], rightsConfirmed: true as const, license: OFFICIAL_LICENSE };

    if (input.together) {
      const cover = assetIds.map((id) => covers.get(id)).find((key) => key !== undefined) ?? null;
      const { package: row } = await this.submit(
        actorId,
        input.campaignId,
        { ...base, ...input.together, assetIds, pictureAssetIds: assetIds.slice(0, 60) },
        now,
        cover,
      );

      return { created: [{ packageId: row.id, assetIds }], skipped: [] };
    }

    const singles = new Map(
      (await this.repository.listOfficialOf(this.db, input.campaignId))
        .filter(({ newest }) => newest.assetIds.length === 1)
        .map(({ package: row, newest }) => [newest.assetIds[0] as string, row.id]),
    );
    const translations = await this.assets.translations.ofAssets(this.db, assetIds);
    const created: { packageId: string; assetIds: string[] }[] = [];
    const skipped: { assetId: string; packageId: string }[] = [];

    for (const asset of found) {
      const kept = singles.get(asset.id);

      if (kept) {
        skipped.push({ assetId: asset.id, packageId: kept });
        continue;
      }
      const language = asset.language ?? "de";
      const texts = (title: string, summary: string | null) => ({
        title: clip(title, PACKAGE_TITLE_MAX),
        summary: clip(summary?.trim() || title, PACKAGE_SUMMARY_MAX),
        description: "",
      });
      const further = Object.fromEntries(
        Object.entries(translations.get(asset.id) ?? {}).flatMap(([other, translation]) =>
          other === language || !translation ? [] : [[other, texts(translation.title ?? asset.title, translation.summary ?? asset.summary)]],
        ),
      );
      const { package: row } = await this.submit(
        actorId,
        input.campaignId,
        { ...base, ...texts(asset.title, asset.summary), language, translations: further, assetIds: [asset.id] },
        now,
        covers.get(asset.id) ?? null,
      );

      created.push({ packageId: row.id, assetIds: [asset.id] });
    }
    return { created, skipped };
  }

  /**
   * The active content of one kind of a workbench or the official library, by name, each with the
   * official package of its own there (null without). 404 outside official campaigns.
   */
  async officialCandidates(
    campaignId: string,
    assetType: AssetType,
  ): Promise<{ assetId: string; title: string; summary: string | null; packageId: string | null }[]> {
    if (!(await this.rulesetOf(campaignId)).official) throw new NotFoundError("Campaign not found");
    const ids = await this.assets.listActiveIds(this.db, campaignId, [assetType]);
    const singles = new Map(
      (await this.repository.listOfficialOf(this.db, campaignId))
        .filter(({ newest }) => newest.assetIds.length === 1)
        .map(({ package: row, newest }) => [newest.assetIds[0] as string, row.id]),
    );

    return [...(await this.assets.findMany(ids)).values()]
      .map((asset) => ({ assetId: asset.id, title: asset.title, summary: asset.summary, packageId: singles.get(asset.id) ?? null }))
      .sort((a, b) => a.title.localeCompare(b.title, "de"));
  }

  /**
   * With a new official version of a ruleset: every official package of its workbench whose
   * content changed since its newest version gets a new version under that label, with the texts,
   * cover and licence it had (none while a version is still built, or under that label already).
   */
  async renewOfficial(actorId: string, input: { campaignId: string; label: string; note: string | null }, now: Date): Promise<string[]> {
    const renewed: string[] = [];

    for (const { package: row, newest } of await this.repository.listOfficialOf(this.db, input.campaignId)) {
      if (newest.status === "BUILDING" || newest.status === "IN_REVIEW" || newest.assetIds.length === 0) continue;
      const current = await this.packages.sourceSequence(this.db, input.campaignId, actorId, newest.assetIds);

      if (newest.sourceSequence !== null && current <= newest.sourceSequence) continue;
      if (await this.repository.findLabel(this.db, row.id, input.label)) continue;
      await this.submit(
        actorId,
        input.campaignId,
        {
          kind: "CONTENT",
          packageId: row.id,
          title: newest.title,
          summary: newest.summary,
          description: newest.description,
          language: newest.language as CreateMarketplacePackageDto["language"],
          label: input.label,
          changelog: input.note ?? undefined,
          tags: newest.tags,
          assetIds: newest.assetIds,
          pictureAssetIds: newest.pictureOrder.slice(0, 60),
          rightsConfirmed: true,
        },
        now,
      );
      renewed.push(row.id);
    }
    return renewed;
  }

  private async assertRoom(tx: AppDatabase, actorId: string, limit: number): Promise<void> {
    await lockForKey(tx, `marketplace:packages:${actorId}`);
    if ((await this.repository.countPublished(tx, actorId)) >= limit) {
      throw new ConflictError("Package limit reached", { reason: "packageLimit", limit });
    }
  }

  private async rulesetOf(campaignId: string): Promise<{
    code: string;
    editionYear: number;
    name: string;
    description: string | null;
    kind: "CAMPAIGN" | "WORKBENCH" | "OFFICIAL" | "LIBRARY";
    official: boolean;
  }> {
    const campaign = await this.campaigns.findExportedCampaign(this.db, campaignId);

    if (!campaign) throw new NotFoundError("Campaign not found");
    const { ruleset } = await this.rulesets.loadAggregate(this.db, campaign.rulesetId);

    return {
      code: ruleset.code,
      editionYear: ruleset.editionYear,
      name: campaign.name,
      description: campaign.description,
      kind: campaign.kind,
      official: campaign.official,
    };
  }

  /**
   * The edition a package fits: that of the rule content it brings of its own, when all of it
   * belongs to one edition; null (every edition) for story content only, edition-free rule content
   * or rule content of several editions.
   */
  private async editionOf(campaignId: string, actorId: string, kind: "CONTENT" | "CAMPAIGN", assetIds: readonly string[]): Promise<number | null> {
    const own = await this.packages.ownRuleContent(this.db, { campaignId, actorId, kind, assetIds });

    if (own.length === 0) return null;
    const rulesets = await this.assets.rulesetsOfContents(this.db, own.map((assetId) => ({ campaignId, assetId })));
    const rulesetIds = [...new Set([...rulesets.values()].flatMap((ids) => ids ?? []))];
    const years = new Set(
      await Promise.all(rulesetIds.map(async (id) => (await this.rulesets.loadAggregate(this.db, id)).ruleset.editionYear)),
    );

    return years.size === 1 ? ([...years][0] as number) : null;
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
    let pictures: PackagePicture[] = [];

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
        license: version.license,
        key,
        campaign: {
          name: campaign.name,
          description: campaign.description,
          ruleset: { code: campaign.code, editionYear: campaign.editionYear },
        },
        builtAt: new Date(),
      });
      const cover = version.coverSourceKey ? await this.copyCover(version.coverSourceKey, coverKey) : null;
      pictures = await this.freezePictures(row.id, version, version.sourceCampaignId, built.contents);
      // Library entries and official workbench packages need no review.
      const direct = row.visibility === "PRIVATE" || row.fromWorkbench;
      const storageLimit = row.visibility === "PRIVATE" ? await this.accountStorage.findLimit(row.authorId) : null;
      const builtAt = new Date();
      const done = await this.transactionManager.inTransaction(async (tx) => {
        if (storageLimit !== null && !(await this.fitsStorage(tx, row.authorId, storageLimit, built.sizeBytes, builtAt))) {
          return "storageFull" as const;
        }
        const updated = await this.repository.updateVersion(tx, version.id, "BUILDING", {
          status: direct ? "APPROVED" : "IN_REVIEW",
          storageKey: key,
          coverKey: cover,
          sizeBytes: built.sizeBytes,
          counts: built.counts,
          contents: built.contents,
          overview: built.overview,
          licenses: built.licenses,
          pictures,
          builtAt,
          reviewedAt: direct ? builtAt : null,
        });

        if (updated && direct) {
          await this.listVersion(tx, row.id, updated, builtAt);
          // A library entry's author made the change: their campaigns offer it in settings › Daten, no letter.
          if (row.visibility !== "PRIVATE") {
            await this.updates.announce(tx, { sourceKind: "PACKAGE", sourceId: row.id, versionId: updated.id, at: updated.submittedAt });
          }
        }
        if (updated) await notifyAdminChange(tx, { resource: "marketplace", packageId: row.id });
        return updated;
      });

      if (!done || done === "storageFull") {
        await this.removeObject(key);
        if (cover) await this.removeObject(cover);
        for (const picture of pictures) await this.removeObject(picture.key);
        if (done === "storageFull") await this.failBuild(row, version, "storageFull");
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
      for (const picture of pictures) await this.removeObject(picture.key);
      if (error instanceof NotFoundError) {
        await this.failBuild(row, version, "campaignGone");
        return;
      }
      await this.failBuild(row, version, error instanceof StorageError ? "storage" : "unexpected");
      reportErrorInContext(error, "Building a marketplace package failed", { task: "marketplace.build" });
    }
  }

  /** Whether a built library version fits the author's storage (checked under the storage's lock). */
  private async fitsStorage(tx: AppDatabase, authorId: string, limitBytes: number, sizeBytes: number, now: Date): Promise<boolean> {
    await this.accountStorage.lock(tx, authorId);
    try {
      await this.accountStorage.assertFits(tx, { accountId: authorId, limitBytes, sizeBytes, now });
      return true;
    } catch (error) {
      // Full: the version fails as `storageFull` instead of being kept.
      if (error instanceof StorageError) return false;
      throw error;
    }
  }

  /**
   * Copies the covers of the content a version holds next to its file: the author's choice first in
   * their order, then by kind and name, at most `PICTURES_PER_KIND` per kind that wasn't chosen.
   */
  private async freezePictures(
    packageId: string,
    version: MarketplacePackageVersionRow,
    campaignId: string,
    contents: PackageContents,
  ): Promise<PackagePicture[]> {
    const entries = contents.flatMap((kind) =>
      (kind.assetIds ?? []).map((assetId, index) => {
        const translations = Object.entries(kind.translations ?? {}).flatMap(([language, translated]) =>
          translated?.names[index] ? [[language, translated.names[index]] as const] : [],
        );

        return {
          assetId,
          file: kind.file,
          name: kind.names[index] ?? "",
          ...(translations.length > 0 ? { translations: Object.fromEntries(translations) } : {}),
        };
      }),
    );
    const sources = await this.media.coverVariantKeys(campaignId, entries.map((entry) => entry.assetId));
    const chosen = new Map(version.pictureOrder.map((assetId, index) => [assetId, index]));
    const rank = (assetId: string) => chosen.get(assetId) ?? Number.MAX_SAFE_INTEGER;
    const ordered = entries.filter((entry) => sources.has(entry.assetId)).sort((first, second) => rank(first.assetId) - rank(second.assetId));
    const perKind = new Map<string, number>();
    const pictures: PackagePicture[] = [];

    for (const entry of ordered) {
      if (pictures.length >= PICTURES_TOTAL) break;
      const taken = perKind.get(entry.file) ?? 0;

      if (taken >= PICTURES_PER_KIND && !chosen.has(entry.assetId)) continue;
      const key = `marketplace/${packageId}/${version.id}-picture-${pictures.length}.webp`;

      if (await this.copyCover(sources.get(entry.assetId) as string, key)) {
        perKind.set(entry.file, taken + 1);
        pictures.push({ ...entry, key });
      }
    }
    return pictures;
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
  async coverLinks(
    versions: readonly { id: string; coverKey: string | null; pictures?: readonly PackagePicture[] | null }[],
  ): Promise<Map<string, CoverLink>> {
    const links = new Map<string, CoverLink>();

    for (const version of versions) {
      // Without a cover of its own the version shows the first picture of its content.
      const link = version.coverKey
        ? await this.pictureLink(version.id, version.coverKey, 0)
        : version.pictures?.[0]
          ? await this.pictureLink(version.id, version.pictures[0].key, 1)
          : null;

      if (link) links.set(version.id, link);
    }
    return links;
  }

  /** Links to the pictures of a version's content, in their order. */
  async pictureLinks(version: { id: string; pictures: readonly PackagePicture[] | null }): Promise<(PackagePicture & CoverLink)[]> {
    return Promise.all(
      (version.pictures ?? []).map(async (picture, index) => ({ ...picture, ...(await this.pictureLink(version.id, picture.key, index + 1)) })),
    );
  }

  /** A picture of a version (`tag` 0 its cover, n its content's nth picture) as `coverLinks` hands it out. */
  private async pictureLink(versionId: string, key: string, tag: number): Promise<CoverLink> {
    const { expiresAt } = downloadUrlWindow(this.downloadUrlTtlSeconds);
    const expiresInSeconds = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
    const url = this.storage.supportsDirectDownload
      ? await this.storage.createDownloadUrl(key, this.downloadUrlTtlSeconds, {
          contentType: "image/webp",
          cacheControl: `private, max-age=${this.downloadUrlTtlSeconds}`,
        })
      : `${API_BASE_PATH}/marketplace/covers/${this.linkSigner.sign({ id: versionId, tag, expiresAt: expiresAt.getTime() })}`;

    return { url, expiresInSeconds };
  }

  /** The cover behind a link of `coverLinks`; a damaged or expired link, or a cover gone, is a 404. */
  async openCover(token: string): Promise<Readable> {
    const signed = this.linkSigner.verify(token);
    const version = signed ? await this.repository.findVersion(this.db, signed.id) : null;

    const key = signed && version ? (signed.tag === 0 ? version.coverKey : version.pictures?.[signed.tag - 1]?.key) : null;

    if (!key || !(await this.storage.exists(key))) throw new NotFoundError("Cover not found");
    return this.storage.getStream(key);
  }

  private async failBuild(row: MarketplacePackageRow, version: MarketplacePackageVersionRow, failure: string): Promise<void> {
    await this.transactionManager.inTransaction(async (tx) => {
      await this.repository.updateVersion(tx, version.id, "BUILDING", { status: "FAILED", failure });
      await notifyAdminChange(tx, { resource: "marketplace", packageId: row.id });
    });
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
      official: query.official,
      offered: query.offered,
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

    const approved = versions.filter((version) => version.status === "APPROVED");

    return {
      row,
      listed,
      approved,
      publishers: await this.repository.listDisplayNames(
        this.db,
        approved.flatMap((version) => (version.submittedBy ? [version.submittedBy] : [])),
      ),
      viewer: {
        own: row.authorId === actorId,
        adopted: await this.repository.hasAdopted(this.db, row.id, actorId),
        reported: await this.repository.hasReported(this.db, row.id, actorId),
      },
    };
  }

  /**
   * Where the viewer already uses these packages: the campaigns they lead or edit holding them,
   * by package id.
   */
  async usedIn(actorId: string, packageIds: readonly string[]): Promise<Map<string, { id: string; slug: string; name: string }[]>> {
    if (packageIds.length === 0) return new Map();
    const led = await this.campaigns.listLedBy(actorId);
    const holding = await this.updates.campaignsHolding(led.map((campaign) => campaign.id), packageIds);

    return new Map([...holding].map(([packageId, campaignIds]) => [packageId, led.filter((campaign) => campaignIds.includes(campaign.id))]));
  }

  /** The author's packages with every version; administrators also keep every official workbench's. */
  async listOwn(actorId: string, administrator = false) {
    const rows = await this.repository.listOwn(this.db, actorId, administrator);
    const versions = await this.repository.listVersions(this.db, rows.map((row) => row.id));

    return rows.map((row) => ({ row, versions: versions.filter((version) => version.packageId === row.id) }));
  }

  /**
   * Deletes an own package for good (a library entry or a published package): every version with
   * its file and cover, its reports and adoptions; a version being built or reviewed goes too.
   * Campaigns that took it over keep their copies, no update is offered to them any more, and a
   * published package frees its place in the plan's limit. Every administrator may delete an
   * official workbench's package. Imports still reading one of its files fail.
   */
  async delete(packageId: string, actorId: string, administrator = false): Promise<void> {
    const row = await this.repository.findPackage(this.db, packageId);

    if (!row || (row.authorId !== actorId && !(administrator && row.fromWorkbench))) throw new NotFoundError("Package not found");
    const versions = await this.repository.listVersions(this.db, [row.id]);

    await this.transactionManager.inTransaction(async (tx) => {
      await this.repository.deletePackage(tx, row.id);
      await notifyAdminChange(tx, { resource: "marketplace", packageId: row.id });
    });
    for (const version of versions) {
      if (version.storageKey) await this.removeObject(version.storageKey);
      if (version.coverKey) await this.removeObject(version.coverKey);
      for (const picture of version.pictures ?? []) await this.removeObject(picture.key);
    }
    logEvent(LOG_EVENTS.marketplace.deleted, { id: row.id, visibility: row.visibility, versions: versions.length });
    this.announce(row.authorId);
    if (row.authorId !== actorId) this.announce(actorId);
  }

  /**
   * Deletes every package of a deleted account in the erasure's transaction (`AccountErasure`), as
   * `delete` does one; returns the removal of their files once it committed.
   */
  async deleteAllOfAuthor(tx: AppDatabase, accountId: string): Promise<() => Promise<void>> {
    const rows = await this.repository.listOwn(tx, accountId, false);
    const versions = await this.repository.listVersions(tx, rows.map((row) => row.id));

    for (const row of rows) {
      await this.repository.deletePackage(tx, row.id);
      await notifyAdminChange(tx, { resource: "marketplace", packageId: row.id });
    }

    return async () => {
      for (const version of versions) {
        if (version.storageKey) await this.removeObject(version.storageKey);
        if (version.coverKey) await this.removeObject(version.coverKey);
        for (const picture of version.pictures ?? []) await this.removeObject(picture.key);
      }
      for (const row of rows) {
        logEvent(LOG_EVENTS.marketplace.deleted, {
          id: row.id,
          visibility: row.visibility,
          versions: versions.filter((version) => version.packageId === row.id).length,
        });
      }
    };
  }

  /** Library entries' versions count towards their author's storage (`media.accountBytes`). */
  registerLibraryStorage(): void {
    this.accountStorage.register((db, accountId) => this.repository.sumLibraryBytes(db, accountId));
  }

  /** Reports a listed package (409 `ownPackage` for the author's own, `alreadyReported` once more). */
  /**
   * Offers an official content package to new campaigns (or stops): only public, official content
   * packages, else 409 `notOfferable`.
   */
  async setOffered(packageId: string, offered: boolean): Promise<void> {
    const row = await this.repository.findPackage(this.db, packageId);

    if (!row) throw new NotFoundError("Package not found");
    if (!row.official || row.kind !== "CONTENT" || row.visibility !== "PUBLIC") {
      throw new ConflictError("Only official content packages are offered to new campaigns", { reason: "notOfferable" });
    }
    if (row.offeredOnCreate === offered) return;
    await this.repository.updatePackage(this.db, row.id, { offeredOnCreate: offered });
    logEvent(LOG_EVENTS.marketplace.offered, { id: row.id, offered });
    this.realtime.invalidate({ kind: "user", userId: row.authorId }, { resource: "marketplace", campaignId: null });
  }

  /**
   * In the action creating a campaign: the official content packages chosen to come along, queued
   * after the official package (409 `packageNotOffered` with `packageIds` for any not offered for
   * the campaign's edition). Each counts as adopted by the creator.
   */
  async takeAlong(
    tx: AppDatabase,
    created: { campaignId: string; rulesetId: string; actorId: string; packageIds: readonly string[]; occurredAt: Date },
  ): Promise<void> {
    if (created.packageIds.length === 0) return;
    const { ruleset } = await this.rulesets.loadAggregate(tx, created.rulesetId);
    const offered = await this.repository.listOffered(tx, created.packageIds, ruleset.editionYear);
    const found = new Map(offered.map((entry) => [entry.row.id, entry]));
    const missing = created.packageIds.filter((id) => !found.has(id) || !found.get(id)?.version.storageKey);

    if (missing.length > 0) {
      throw new ConflictError("Packages not offered to this campaign", { reason: "packageNotOffered", packageIds: missing });
    }
    const chosen = created.packageIds.map((id) => found.get(id) as (typeof offered)[number]);

    await this.packages.queueImports(tx, {
      campaignId: created.campaignId,
      actorId: created.actorId,
      items: chosen.map(({ row, version }) => ({
        packageId: row.id,
        packageVersionId: version.id,
        storageKey: version.storageKey as string,
        sizeBytes: version.sizeBytes ?? 1,
        fileName: `${row.title} ${version.label}.zip`,
      })),
      now: created.occurredAt,
    });
    for (const { row, version } of chosen) {
      if (row.authorId !== created.actorId) await this.repository.recordAdoption(tx, { packageId: row.id, userId: created.actorId, versionId: version.id });
    }
  }

  async report(packageId: string, actorId: string, input: { reason: MarketplaceReportRow["reason"]; text?: string | undefined }, now: Date) {
    const row = await this.repository.findListed(this.db, packageId, actorId);

    if (!row) throw new NotFoundError("Package not found");
    if (row.authorId === actorId) throw new ConflictError("Own packages aren't reported", { reason: "ownPackage" });
    const report = await this.transactionManager.inTransaction(async (tx) => {
      const created = await this.repository.createReport(tx, {
        packageId: row.id,
        packageTitle: row.title,
        reporterId: actorId,
        reason: input.reason,
        text: input.text || null,
        createdAt: now,
      });
      if (created) {
        await notifyAdminChange(tx, { resource: "marketplace", packageId: row.id });
        const received: MarketplaceReportReceivedEvent = {
          id: randomUUID(),
          name: MARKETPLACE_REPORT_RECEIVED_EVENT,
          occurredAt: now,
          campaignId: null,
          actorId,
          payload: { reportId: created.id },
        };
        await this.eventBus.record(tx, [received]);
      }
      return created;
    });

    if (!report) throw new ConflictError("The package was reported before", { reason: "alreadyReported" });
    logEvent(LOG_EVENTS.marketplace.reported, { id: row.id, reason: input.reason });
  }

  /** Deletes decided reports past their retention (`MarketplaceRepository.deleteExpiredReports`). */
  async deleteExpiredReports(now: Date): Promise<void> {
    const deleted = await this.repository.deleteExpiredReports(this.db, now);
    if (deleted > 0) logEvent(LOG_EVENTS.job.retentionApplied, { name: "marketplace.reports.retention", deleted });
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

  /**
   * Copies content of the actor's library into a campaign the actor leads or edits, keeping it
   * linked for updates: through a library entry holding exactly that content (`packageId`: the
   * entry's content), made when there is none and given a new version when the library's content
   * changed since. While that version is built the answer is `PREPARING` (the author hears of it
   * over realtime `marketplace` and asks again); once it is there the campaign's import of it starts
   * (`STARTED`): an update of the entry when the campaign holds an older version, else a new copy.
   * Rule content naming rulesets must name the campaign's (409 `rulesetMismatch` with `assetIds`);
   * content that isn't the library's is 409 `contentUnavailable`.
   */
  async copyFromLibrary(input: {
    actorId: string;
    campaignId: string;
    assetIds?: readonly string[] | undefined;
    packageId?: string | undefined;
    now: Date;
  }): Promise<{ status: "PREPARING" | "STARTED"; packageId: string; started: CampaignImportRow | null }> {
    const library = await this.campaigns.findLibraryOf(input.actorId);
    const target = await this.campaigns.findExportedCampaign(this.db, input.campaignId);

    if (!library || !target) throw new NotFoundError("Library not found");
    if (target.kind !== "CAMPAIGN") throw new ConflictError("Only campaigns take library content", { reason: "packageKind", kind: target.kind });

    const own = (await this.repository.listOwn(this.db, input.actorId)).filter(
      (row) => row.visibility === "PRIVATE" && row.sourceCampaignId === library.id,
    );
    const versions = await this.repository.listVersions(this.db, own.map((row) => row.id));
    const newestOf = (packageId: string) =>
      versions.filter((version) => version.packageId === packageId).sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime())[0] ?? null;
    let entry = input.packageId ? (own.find((row) => row.id === input.packageId) ?? null) : null;

    if (input.packageId && !entry) throw new NotFoundError("Package not found");
    const assetIds = [...new Set(entry ? (newestOf(entry.id)?.assetIds ?? []) : (input.assetIds ?? []))].sort();
    const selection = await this.selection(library.id, input.actorId, assetIds);

    if (assetIds.length === 0 || selection.refused.length > 0) {
      throw new ConflictError("Content can't be copied", { reason: "contentUnavailable", assetIds: selection.refused });
    }
    const rulesets = await this.assets.rulesetsOfContents(
      this.db,
      selection.included.map((included) => ({ campaignId: library.id, assetId: included.assetId })),
    );
    const unfitting = [...rulesets].flatMap(([assetId, ids]) => (ids === null || ids.includes(target.rulesetId) ? [] : [assetId]));

    if (unfitting.length > 0) {
      throw new ConflictError("Content names other rulesets than the campaign's", { reason: "rulesetMismatch", assetIds: unfitting });
    }

    entry ??= own.find((row) => {
      const held = newestOf(row.id)?.assetIds ?? [];

      return held.length === assetIds.length && [...held].sort().every((id, index) => id === assetIds[index]);
    }) ?? null;
    const newest = entry ? newestOf(entry.id) : null;
    const current = await this.packages.sourceSequence(this.db, library.id, input.actorId, assetIds);

    if (newest && (newest.status === "BUILDING" || newest.status === "IN_REVIEW")) {
      return { status: "PREPARING", packageId: (entry as MarketplacePackageRow).id, started: null };
    }
    if (!entry || !newest || newest.status !== "APPROVED" || (newest.sourceSequence ?? 0) < current) {
      const labels = new Set(versions.filter((version) => version.packageId === entry?.id).map((version) => version.label));
      let number = labels.size + 1;

      while (labels.has(String(number))) number += 1;
      const title = selection.included
        .filter((included) => assetIds.includes(included.assetId))
        .map((included) => included.title)
        .join(", ")
        .slice(0, 120) || "Bibliothek";
      const submitted = await this.submit(
        input.actorId,
        library.id,
        {
          kind: "CONTENT",
          title: entry?.title ?? title,
          summary: entry?.summary ?? title.slice(0, 200),
          language: (entry?.language as "de" | "en" | undefined) ?? "de",
          label: String(number),
          assetIds,
          description: "",
          tags: [],
          ...(entry ? { packageId: entry.id } : { visibility: "PRIVATE" as const }),
        },
        input.now,
      );

      return { status: "PREPARING", packageId: submitted.package.id, started: null };
    }

    const install = await this.updates.findInstall(this.db, input.campaignId, "PACKAGE", entry.id);
    const started =
      install && install.versionId !== newest.id
        ? await this.updates.startUpdate({ campaignId: input.campaignId, installId: install.id, actorId: input.actorId, now: input.now })
        : await this.adopt({ packageId: entry.id, actorId: input.actorId, campaignId: input.campaignId, now: input.now });

    return { status: "STARTED", packageId: entry.id, started };
  }

  /**
   * Copies content of a campaign into the actor's library (set up before, else 404): its frozen
   * file is built right away and imported into the library, checked and confirmed like any import.
   * The copies there are the actor's own, without a link back to the campaign.
   */
  async saveToLibrary(input: { actorId: string; campaignId: string; assetIds: readonly string[]; now: Date }): Promise<CampaignImportRow> {
    const library = await this.campaigns.findLibraryOf(input.actorId);
    const source = await this.rulesetOf(input.campaignId);

    if (!library) throw new NotFoundError("Library not found");
    if (source.kind === "LIBRARY") throw new ConflictError("Content of the library is there already", { reason: "packageKind", kind: source.kind });

    const selection = await this.selection(input.campaignId, input.actorId, input.assetIds);

    if (selection.refused.length > 0) {
      throw new ConflictError("Content can't go into the library", { reason: "contentUnavailable", assetIds: selection.refused });
    }
    const key = `library-saves/${library.id}/${randomUUID()}.zip`;
    const built = await this.packages.build({
      db: this.db,
      campaignId: input.campaignId,
      actorId: input.actorId,
      kind: "CONTENT",
      assetIds: input.assetIds,
      license: null,
      key,
      campaign: { name: source.name, description: source.description, ruleset: { code: source.code, editionYear: source.editionYear } },
      builtAt: input.now,
    });
    const started = await this.packages.startImport({
      campaignId: library.id,
      actorId: input.actorId,
      packageId: null,
      packageVersionId: null,
      storageKey: key,
      sizeBytes: built.sizeBytes,
      fileName: `${source.name}.zip`,
      now: input.now,
    });

    logEvent(LOG_EVENTS.marketplace.savedToLibrary, { id: started.id, assets: input.assetIds.length }, { campaignId: input.campaignId });
    return started;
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

/** The texts of a package made of several pieces of official content, in its language and further ones. */
type OfficialGroupTexts = Pick<CreateMarketplacePackageDto, "title" | "summary" | "description" | "language" | "translations">;

/** Official packages allow their use within the app; the content they hold names its own licence (the SRD). */
const OFFICIAL_LICENSE = { code: "QUESTARIA", attribution: null } as const;
const PACKAGE_TITLE_MAX = 120;
const PACKAGE_SUMMARY_MAX = 200;

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

function versionInfo(version: MarketplacePackageVersionRow, row: Pick<MarketplacePackageRow, "visibility" | "official">) {
  return {
    packageId: version.packageId,
    library: row.visibility === "PRIVATE",
    official: row.official,
    versionId: version.id,
    title: version.title,
    label: version.label,
    note: version.changelog,
    storageKey: version.status === "APPROVED" ? version.storageKey : null,
    sizeBytes: version.sizeBytes,
    at: version.submittedAt,
  };
}
