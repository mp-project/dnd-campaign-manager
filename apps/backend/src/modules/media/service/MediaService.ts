import { inShownLanguage } from "#src/modules/media/domain/inShownLanguage";
import type { Readable } from "node:stream";

import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { API_BASE_PATH } from "#core/config/constants";
import { campaignRoleOf } from "#core/content/viewer";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { findPgErrorCode } from "#core/db/findPgErrorCode";
import { ConflictError, NotFoundError } from "#core/error/http/index";
import type { ListAssetCoversDto, ResponseAssetCoverDto } from "#src/modules/media/domain/dto/AssetCoversDto";
import type { ResponseAssetPictureDto } from "#src/modules/media/domain/dto/AssetPicturesDto";
import { type ResponseMediaLinkDto, toMediaLinkResponse } from "#src/modules/media/domain/dto/MediaLinkDto";
import type { ActionScope, ChangeResult } from "#core/history/types";
import { downloadUrlWindow, normalizeFilename, type StoragePort } from "#core/storage/index";
import type {
  AssetRow,
  AssetsService,
  ContentAccess,
} from "#src/modules/assets/index";
import type {
  AttachMediaDto,
  UpdateAssetMediaDto,
} from "#src/modules/media/domain/dto/RequestMediaDto";
import type {
  AssetMediaRow,
  MediaFileRow,
  MediaRepository,
  MediaVariantRow,
} from "#src/modules/media/domain/repository/MediaRepository";
import {
  assertAltTextForPlayers,
  createTrackedAssetMedia,
  type TrackedAssetMedia,
} from "#src/modules/media/history/TrackedAssetMedia";
import type { MediaCleanupService } from "#src/modules/media/service/MediaCleanupService";
import { MediaLinkSigner } from "#src/modules/media/service/MediaLinkSigner";
import { VARIANT_MIME_TYPES } from "#src/modules/media/domain/mediaVariantTypes";

type MediaDeliveryConfig = {
  downloadUrlTtlSeconds: number;
};

/** What a request gets: the file itself, or a smaller variant of it. */
type MediaContentTarget = {
  mediaId: string;
  /** The variant delivered; null for the original, also when a requested variant isn't ready. */
  kind: MediaVariantRow["kind"] | null;
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  etag: string;
  /** Only images are shown inline; everything else downloads. */
  disposition: string;
};

/** A cover players may see, with a link they can load without reading its content. */
type PlayerCover = { link: ResponseMediaLinkDto; altText: string | null };

type MediaContentLink = { url: string; expiresAt: Date };

type AssignmentPath = { campaignId: string; assetId: string; assignmentId: string };

/**
 * Files and their assignments to assets.
 *
 * Methods taking an action scope are meant to be called by use cases inside their own action, also
 * those of domain modules; they do not check rights, which remain the caller's responsibility.
 */
export class MediaService {
  public readonly trackedAssignment: TrackedAssetMedia;

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: MediaRepository,
    private readonly storage: StoragePort,
    private readonly assets: PublicService<AssetsService>,
    campaignAccess: CampaignAccessPort,
    private readonly cleanup: MediaCleanupService,
    public readonly config: MediaDeliveryConfig,
    private readonly linkSigner: MediaLinkSigner = new MediaLinkSigner(),
  ) {
    this.trackedAssignment = createTrackedAssetMedia({
      resolveRole: async (campaignId, actorId, tx) =>
        campaignRoleOf(await campaignAccess.findCampaignRole(campaignId, actorId, tx)),
      assertAssetChangeable: async (assetId, tx) => {
        this.assertNotArchived(await assets.requireAsset(tx, assetId));
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Files
  // ---------------------------------------------------------------------------

  /** Global files are visible to every campaign; files of other campaigns are reported as 404. */
  async requireFileInCampaign(
    campaignId: string,
    mediaId: string,
    db: AppDatabase = this.db,
  ): Promise<MediaFileRow> {
    const file = await this.repository.findFileById(db, mediaId);

    if (!file || (file.scope === "CAMPAIGN" && file.campaignId !== campaignId)) {
      throw new NotFoundError("Media not found");
    }

    return file;
  }

  /**
   * The storage key of a picture's display variant (WebP, without metadata), for content leaving
   * the campaign as a frozen copy; null when the file isn't the campaign's, isn't a picture or its
   * variant isn't made yet.
   */
  async displayVariantKey(campaignId: string, mediaId: string): Promise<string | null> {
    const file = await this.repository.findFileById(this.db, mediaId);

    if (!file || file.campaignId !== campaignId || file.status !== "READY") return null;
    const [variant] = await this.repository.listReadyVariants(this.db, [file.id], "DISPLAY");

    return variant?.storageKey ?? null;
  }

  /**
   * The display variant keys of the covers of content of the campaign (the asset's first cover with
   * a ready variant; shared official files too), by asset id; content without one is left out.
   */
  async coverVariantKeys(campaignId: string, assetIds: readonly string[]): Promise<Map<string, string>> {
    const covers = inShownLanguage(await this.repository.listCoversOfAssets(this.db, assetIds)).filter(
      (row) => row.file.campaignId === campaignId || row.file.scope === "SYSTEM",
    );
    const variants = new Map(
      (await this.repository.listReadyVariants(this.db, [...new Set(covers.map((row) => row.file.id))], "DISPLAY")).map(
        (variant) => [variant.mediaId, variant.storageKey],
      ),
    );
    const keys = new Map<string, string>();

    for (const row of covers) {
      const key = variants.get(row.file.id);

      if (key && !keys.has(row.assignment.assetId)) keys.set(row.assignment.assetId, key);
    }
    return keys;
  }

  /**
   * Links to the display variant of these campaigns' pictures, by campaign id; pictures whose
   * variant isn't ready yet are left out. Every member sees the picture, only ever as its variant.
   */
  async campaignPictureLinks(campaignIds: readonly string[]): Promise<Map<string, ResponseMediaLinkDto>> {
    const files = await this.repository.listCampaignPictures(this.db, campaignIds);
    const targets = await this.resolveContentTargets([...files.values()], "DISPLAY", { variantsOnly: true });
    const links = new Map<string, ResponseMediaLinkDto>();

    for (const [campaignId, file] of files) {
      const target = targets.get(file.id);
      if (!target) continue;
      links.set(campaignId, toMediaLinkResponse({ mediaId: file.id, mimeType: target.mimeType, ...(await this.createContentLink(target)) }));
    }
    return links;
  }

  /**
   * Links to the display variant of the covers players may see (`WITH_ASSET`), by asset id, for
   * showing the picture of content they can't read themselves. Who may see it decides the caller.
   */
  async playerCoverLinks(assetIds: readonly string[]): Promise<Map<string, PlayerCover>> {
    const rows = inShownLanguage(await this.repository.listCoversOfAssets(this.db, assetIds)).filter(
      ({ assignment }) => assignment.visibility === "WITH_ASSET",
    );
    const targets = await this.resolveContentTargets(rows.map(({ file }) => file), "DISPLAY", { variantsOnly: true });
    const covers = new Map<string, PlayerCover>();

    for (const { assignment, file } of rows) {
      const target = targets.get(file.id);
      if (!target || covers.has(assignment.assetId)) continue;
      covers.set(assignment.assetId, {
        altText: assignment.altText,
        link: toMediaLinkResponse({ mediaId: file.id, mimeType: target.mimeType, ...(await this.createContentLink(target)) }),
      });
    }
    return covers;
  }

  /** The chosen picture file of a campaign, also before its variant is ready; null without one. */
  async campaignPictureId(campaignId: string): Promise<string | null> {
    return (await this.repository.listCampaignPictures(this.db, [campaignId])).get(campaignId)?.id ?? null;
  }

  /**
   * Chooses one of the campaign's image files as its picture (null: none). A file of another
   * campaign is 404; one that isn't an image or was blocked by the scan is 409 `notPicture`.
   */
  async setCampaignPicture(campaignId: string, mediaId: string | null, actorId: string): Promise<void> {
    if (mediaId !== null) await this.requireCampaignPicture(campaignId, mediaId);
    await this.repository.setCampaignPicture(this.db, campaignId, mediaId, actorId);
  }

  /**
   * One of the campaign's own image files: 404 for a file of another campaign, 409 `notPicture`
   * for one that isn't an image or was blocked by the scan.
   */
  async requireCampaignPicture(campaignId: string, mediaId: string, db: AppDatabase = this.db): Promise<MediaFileRow> {
    const file = await this.repository.findFileById(db, mediaId);

    if (!file || file.scope !== "CAMPAIGN" || file.campaignId !== campaignId) throw new NotFoundError("Media not found");
    if (!file.mimeType.startsWith("image/") || file.status === "QUARANTINED" || file.status === "FAILED") {
      throw new ConflictError("Only an image of the campaign can be its picture", { reason: "notPicture" });
    }
    return file;
  }

  /**
   * A link to the display variant of one of the campaign's pictures for whoever it is shown to,
   * whatever its assignments allow; null while its variant isn't ready or the file is gone.
   */
  async shownPictureLink(campaignId: string, mediaId: string): Promise<ResponseMediaLinkDto | null> {
    const file = await this.repository.findFileById(this.db, mediaId);

    if (!file || file.scope !== "CAMPAIGN" || file.campaignId !== campaignId || !file.mimeType.startsWith("image/")) return null;
    const target = (await this.resolveContentTargets([file], "DISPLAY", { variantsOnly: true })).get(file.id);

    return target ? toMediaLinkResponse({ mediaId: file.id, mimeType: target.mimeType, ...(await this.createContentLink(target)) }) : null;
  }

  /**
   * The cover (or map) of each of the assets the viewer reads, with links in the asked variants.
   * Covers players don't see (not `WITH_ASSET`, unless the content is their own) are left out; the
   * links follow the rules of the file (`listFilesForViewer`, players only get variants).
   */
  async coversFor(
    access: ContentAccess,
    assets: readonly AssetRow[],
    { role, variants }: Pick<ListAssetCoversDto, "role" | "variants">,
  ): Promise<ResponseAssetCoverDto[]> {
    const readable = await access.readableIds("READ", assets);
    const byId = new Map(assets.map((asset) => [asset.id, asset]));
    const rows = inShownLanguage(await this.repository.listCoversOfAssets(this.db, [...readable], role));
    const covers = new Map<string, (typeof rows)[number]>();

    for (const row of rows) {
      const { assignment } = row;
      if (covers.has(assignment.assetId)) continue;
      // Authors see every picture of their own content (as in its media list); others only those for players.
      const asset = byId.get(assignment.assetId);
      const whole = access.isFullView || (asset !== undefined && access.isOwnAuthored(asset));
      if (whole || assignment.visibility === "WITH_ASSET") covers.set(assignment.assetId, row);
    }

    const links = await this.linksFor(access, [...covers.values()].map(({ file }) => file.id), variants);

    return [...covers.values()].map(({ assignment, file }) => ({
      assetId: assignment.assetId,
      mediaId: file.id,
      altText: assignment.altText,
      crop: assignment.crop,
      links: links.get(file.id) ?? [],
    }));
  }

  /**
   * Every picture of many assets (the cover, then the further pictures in their order), by asset in
   * the order given; players only those shown with the content, like the covers.
   */
  async picturesFor(
    access: ContentAccess,
    assets: readonly AssetRow[],
    variants: ListAssetCoversDto["variants"],
  ): Promise<ResponseAssetPictureDto[]> {
    const readable = await access.readableIds("READ", assets);
    const byId = new Map(assets.map((asset) => [asset.id, asset]));
    const rows = inShownLanguage(await this.repository.listPicturesOfAssets(this.db, [...readable]));
    const order = new Map(assets.map((asset, index) => [asset.id, index]));
    const shown = rows
      .filter(({ assignment }) => {
        const asset = byId.get(assignment.assetId);
        return access.isFullView || (asset !== undefined && access.isOwnAuthored(asset)) || assignment.visibility === "WITH_ASSET";
      })
      .filter((row, index, all) => row.assignment.role !== "COVER" || all.findIndex((other) => other.assignment.assetId === row.assignment.assetId && other.assignment.role === "COVER") === index)
      .sort((a, b) => (order.get(a.assignment.assetId) ?? 0) - (order.get(b.assignment.assetId) ?? 0));
    const links = await this.linksFor(access, [...new Set(shown.map(({ file }) => file.id))], variants);

    return shown.map(({ assignment, file }) => ({
      assetId: assignment.assetId,
      assignmentId: assignment.id,
      mediaId: file.id,
      role: assignment.role === "COVER" ? "COVER" : "GALLERY",
      title: assignment.title,
      caption: assignment.caption,
      altText: assignment.altText,
      crop: assignment.crop,
      links: links.get(file.id) ?? [],
    }));
  }

  private async linksFor(
    access: ContentAccess,
    mediaIds: string[],
    variants: ListAssetCoversDto["variants"],
  ): Promise<Map<string, ResponseAssetCoverDto["links"]>> {
    const links = new Map<string, ResponseAssetCoverDto["links"]>();
    if (variants.length === 0 || mediaIds.length === 0) return links;

    const files = await this.listFilesForViewer(access, mediaIds);

    for (const variant of new Set(variants)) {
      const targets = await this.resolveContentTargets(files, variantKindOf(variant), { variantsOnly: !access.isFullView });

      for (const [mediaId, target] of targets) {
        const link = toMediaLinkResponse({ mediaId, mimeType: target.mimeType, ...(await this.createContentLink(target)) });
        links.set(mediaId, [...(links.get(mediaId) ?? []), { ...link, variant }]);
      }
    }

    return links;
  }

  /** Players only get ready files attached for them to an asset they may see. */
  async requireFileForViewer(access: ContentAccess, mediaId: string): Promise<MediaFileRow> {
    const [file] = await this.listFilesForViewer(access, [mediaId]);

    if (!file) {
      throw new NotFoundError("Media not found");
    }

    return file;
  }

  /**
   * The files of `requireFileForViewer`, for many at once; those the viewer may not see (or that
   * don't exist) are left out without a trace. Global files are visible to every campaign. In the
   * full view, a file attached only to content private to somebody else is as private as that
   * content (administrators included); a file attached nowhere stays visible.
   */
  async listFilesForViewer(access: ContentAccess, mediaIds: string[]): Promise<MediaFileRow[]> {
    const { campaignId } = access.viewer;
    const files = (await this.repository.listFilesByIds(this.db, [...new Set(mediaIds)])).filter(
      (file) => file.scope !== "CAMPAIGN" || file.campaignId === campaignId,
    );

    if (access.isFullView) {
      return this.withoutHiddenOnly(access, files);
    }

    const ready = files.filter((file) => file.status === "READY");
    const readyIds = ready.map((file) => file.id);
    const assetIdsByFile = await this.repository.listPlayerAssetIdsOfFiles(this.db, { campaignId, mediaIds: readyIds });
    // Authors see every picture of their own content (a player's character), as its media list shows.
    const anyAssetIdsByFile = await this.repository.listAssetIdsOfFiles(this.db, readyIds);
    const assets = await this.assets.findMany([
      ...new Set([...assetIdsByFile.values(), ...anyAssetIdsByFile.values()].flat()),
    ]);
    const readable = await access.readableIds("MANAGE", [...assets.values()]);
    const own = new Set(
      [...assets.values()].filter((asset) => readable.has(asset.id) && access.isOwnAuthored(asset)).map((asset) => asset.id),
    );

    return ready.filter(
      (file) =>
        (assetIdsByFile.get(file.id) ?? []).some((assetId) => readable.has(assetId)) ||
        (anyAssetIdsByFile.get(file.id) ?? []).some((assetId) => own.has(assetId)),
    );
  }

  private async withoutHiddenOnly(
    access: ContentAccess,
    files: MediaFileRow[],
  ): Promise<MediaFileRow[]> {
    const hidden = access.hiddenAssetIds;

    if (hidden.size === 0 || files.length === 0) {
      return files;
    }

    const assetIdsByFile = await this.repository.listAssetIdsOfFiles(
      this.db,
      files.map((file) => file.id),
    );

    return files.filter((file) => {
      const assetIds = assetIdsByFile.get(file.id) ?? [];

      return assetIds.length === 0 || assetIds.some((assetId) => !hidden.has(assetId));
    });
  }

  /** A variant that isn't ready yet, or doesn't exist for this type, falls back to the file. */
  async resolveContentTarget(
    file: MediaFileRow,
    kind?: MediaVariantRow["kind"],
    options: { variantsOnly?: boolean } = {},
  ): Promise<MediaContentTarget> {
    const target = (await this.resolveContentTargets([file], kind, options)).get(file.id);

    if (!target) {
      throw new NotFoundError("Media not found");
    }

    return target;
  }

  /**
   * Per ready file what to deliver; files that aren't ready have no content yet. With
   * `variantsOnly` (everyone but the full view) images come only as their re-encoded variant,
   * never as the uploaded original with its metadata (EXIF, GPS); one whose variant isn't ready
   * has no content yet.
   */
  async resolveContentTargets(
    files: MediaFileRow[],
    requestedKind?: MediaVariantRow["kind"],
    options: { variantsOnly?: boolean } = {},
  ): Promise<Map<string, MediaContentTarget>> {
    const kind = requestedKind ?? (options.variantsOnly ? "DISPLAY" : undefined);
    const ready = files.filter((file) => file.status === "READY");
    const variants = kind
      ? await this.repository.listReadyVariants(
          this.db,
          ready.map((file) => file.id),
          kind,
        )
      : [];
    const variantByFile = new Map(variants.map((variant) => [variant.mediaId, variant]));

    const deliverable = options.variantsOnly
      ? ready.filter((file) => !VARIANT_MIME_TYPES.has(file.mimeType) || variantByFile.has(file.id))
      : ready;

    return new Map(
      deliverable.map((file) => {
        const variant = variantByFile.get(file.id);

        return [
          file.id,
          variant
            ? {
                mediaId: file.id,
                kind: variant.kind,
                storageKey: variant.storageKey,
                mimeType: variant.mimeType,
                sizeBytes: variant.sizeBytes ?? 0,
                etag: `${file.sha256}-${variant.kind.toLowerCase()}`,
                disposition: contentDisposition(file, variant.mimeType),
              }
            : {
                mediaId: file.id,
                kind: null,
                storageKey: file.storageKey,
                mimeType: file.mimeType,
                sizeBytes: file.sizeBytes,
                etag: file.sha256,
                disposition: contentDisposition(file, file.mimeType),
              },
        ];
      }),
    );
  }

  get supportsDirectDownload(): boolean {
    return this.storage.supportsDirectDownload;
  }

  createContentUrl(target: MediaContentTarget): Promise<string> {
    const ttl = this.config.downloadUrlTtlSeconds;

    return this.storage.createDownloadUrl(target.storageKey, ttl, {
      contentType: target.mimeType,
      contentDisposition: target.disposition,
      cacheControl: `private, max-age=${ttl}`,
    });
  }

  /**
   * A link the browser can fetch without a session, for `<img src>` and the like: the signed
   * storage link, or without one a signed link to the API's own content route. `expiresAt` is the
   * time until which it works at least.
   */
  async createContentLink(target: MediaContentTarget): Promise<MediaContentLink> {
    // Taken before signing: a storage that signs a moment later lands in the same or a later
    // window, so its link lasts at least this long.
    const { expiresAt } = downloadUrlWindow(this.config.downloadUrlTtlSeconds);

    if (this.storage.supportsDirectDownload) {
      return { url: await this.createContentUrl(target), expiresAt };
    }

    const token = this.linkSigner.sign({
      mediaId: target.mediaId,
      kind: target.kind,
      expiresAt: expiresAt.getTime(),
    });

    return { url: `${API_BASE_PATH}/media/links/${token}`, expiresAt };
  }

  /**
   * The content behind a link of `createContentLink`; a damaged or expired link, or a file deleted
   * meanwhile, is a 404.
   */
  async openLinkedContent(
    token: string,
  ): Promise<{ target: MediaContentTarget; stream: Readable }> {
    const signed = this.linkSigner.verify(token);
    const file = signed ? await this.repository.findFileById(this.db, signed.mediaId) : null;

    if (!signed || !file) {
      throw new NotFoundError("Media not found");
    }

    const target = await this.resolveContentTarget(file, signed.kind ?? undefined);

    return { target, stream: await this.openContent(target) };
  }

  async openContent(target: MediaContentTarget): Promise<Readable> {
    if (!(await this.storage.exists(target.storageKey))) {
      throw new NotFoundError("Media not found");
    }

    return this.storage.getStream(target.storageKey);
  }

  /**
   * Only for files without assignments. The row goes first and the object after the commit, so a
   * failing storage can leave an object behind for the cleanup, but never a row without object.
   */
  async deleteIfUnused(params: {
    campaignId: string;
    mediaId: string;
    actorId: string;
  }): Promise<void> {
    const file = await this.transactionManager.inTransaction(async (tx) => {
      const locked = await this.repository.lockFileForDelete(tx, params.mediaId);

      if (!locked || (locked.scope === "CAMPAIGN" && locked.campaignId !== params.campaignId)) {
        throw new NotFoundError("Media not found");
      }

      const usage = await this.repository.countAssignments(tx, [locked.id]);
      const usageCount = usage.get(locked.id) ?? 0;

      if (usageCount > 0) {
        throw new ConflictError("The file is still attached to assets", { usageCount });
      }

      await this.repository.deleteFile(tx, locked.id, params.actorId);

      return locked;
    });

    await this.cleanup.deleteObject(file);
  }

  // ---------------------------------------------------------------------------
  // Assignments, port for domain modules
  // ---------------------------------------------------------------------------

  async attach(
    scope: ActionScope,
    params: {
      campaignId: string;
      assetId: string;
      onlyUploadedBy?: string | null;
    },
    input: AttachMediaDto,
  ): Promise<{ assignment: AssetMediaRow; file: MediaFileRow }> {
    const db = scope.tx;

    await this.assets.lockForUse([params.assetId], db);

    const asset = await this.assets.requireAsset(db, params.assetId);

    this.assets.assertSameCampaign(asset, params.campaignId);

    if (asset.scope !== "CAMPAIGN") {
      throw new ConflictError("Only assets of a campaign can have media", { assetId: asset.id });
    }

    this.assertNotArchived(asset);

    const file = await this.repository.lockFileForUse(db, input.mediaId);

    if (
      !file ||
      (file.scope === "CAMPAIGN" && file.campaignId !== params.campaignId) ||
      (params.onlyUploadedBy && file.uploadedBy !== params.onlyUploadedBy)
    ) {
      throw new NotFoundError("Media not found");
    }

    // A file still being scanned may be attached (an upload right before, an import): it shows
    // once it is `READY`, an infected one never.
    if (file.status !== "READY" && file.status !== "PENDING") {
      throw new ConflictError("The file is not ready", { status: file.status });
    }

    assertRoleFitsFile(input.role, file);

    const values = {
      isImage: file.mimeType.startsWith("image/"),
      visibility: input.visibility,
      altText: input.altText ?? file.altText,
    };

    assertAltTextForPlayers(values);

    if (input.isPrimary) {
      await this.clearPrimary(scope, { assetId: asset.id, role: input.role, language: input.language });
    }

    const assignment = await this.withConstraintErrors(() =>
      scope.create(this.trackedAssignment, {
        ...values,
        campaignId: params.campaignId,
        assetId: asset.id,
        mediaId: file.id,
        role: input.role,
        title: input.title ?? file.title,
        caption: input.caption ?? null,
        language: input.language,
        translations: input.translations,
        crop: input.crop,
        isPrimary: input.isPrimary,
        displayOrder: input.displayOrder,
      }),
    );

    return { assignment, file };
  }

  /**
   * Gives a copy of content (a fork) the pictures and files of its source: the same files, each
   * with the source's role, order, texts and visibility, so the copy looks like what it was made
   * from without a second upload (no new storage). Only files of this campaign that can be
   * delivered; a source of another campaign or without campaign (global content) brings none.
   */
  async copyAssignments(
    scope: ActionScope,
    params: { campaignId: string; fromAssetId: string; toAssetId: string },
  ): Promise<number> {
    const rows = await this.repository.listAssignmentsOfAsset(scope.tx, params.fromAssetId);
    const copies = rows.filter(
      ({ assignment, file }) =>
        assignment.campaignId === params.campaignId &&
        file.status === "READY" &&
        (file.scope !== "CAMPAIGN" || file.campaignId === params.campaignId),
    );

    for (const { assignment } of copies) {
      await scope.create(this.trackedAssignment, {
        campaignId: params.campaignId,
        assetId: params.toAssetId,
        mediaId: assignment.mediaId,
        role: assignment.role,
        title: assignment.title,
        caption: assignment.caption,
        altText: assignment.altText,
        language: assignment.language,
        translations: assignment.translations,
        crop: assignment.crop,
        visibility: assignment.visibility,
        isPrimary: assignment.isPrimary,
        displayOrder: assignment.displayOrder,
        isImage: assignment.isImage,
      });
    }

    return copies.length;
  }

  /**
   * Also covers reordering and choosing the primary file: a new primary replaces the old one.
   * Fields the client sent unchanged while somebody else changed them keep the newer value; they
   * are listed in `merged`.
   */
  /** Who uploaded the file of an assignment; undefined when there is no such assignment (the action answers 404 itself). */
  async assignmentFileUploader(db: AppDatabase, assignmentId: string): Promise<string | null | undefined> {
    const assignment = await this.repository.findAssignmentById(db, assignmentId);
    if (!assignment) return undefined;
    const [file] = await this.repository.listFilesByIds(db, [assignment.mediaId]);
    return file?.uploadedBy ?? null;
  }

  async updateAssignment(
    scope: ActionScope,
    params: AssignmentPath & { command: UpdateAssetMediaDto },
  ): Promise<ChangeResult<AssetMediaRow>> {
    const { expectedVersion, ...patch } = params.command;

    return this.withConstraintErrors(() =>
      scope.change(this.trackedAssignment, params.assignmentId, async (current) => {
        this.assertAssignmentOfPath(current, params);

        if (patch.role !== undefined && patch.role !== current.role) {
          const [file] = await this.repository.listFilesByIds(scope.tx, [current.mediaId]);

          if (file) assertRoleFitsFile(patch.role, file);
        }

        if (patch.isPrimary ?? current.isPrimary) {
          await this.clearPrimary(scope, { ...current, role: patch.role ?? current.role }, current.id);
        }

        return {
          set: Object.fromEntries(
            Object.entries(patch).filter(([, value]) => value !== undefined),
          ),
          baseVersion: expectedVersion,
        };
      }),
    );
  }

  /**
   * The tracks (`TRACK` assignments, by order) of many assets, each with its file, for the audio
   * module's answers. Rights are the caller's: it only reads assets it may show.
   */
  async listTracksOf(
    assetIds: readonly string[],
    db: AppDatabase = this.db,
  ): Promise<Map<string, { assignment: AssetMediaRow; file: MediaFileRow }[]>> {
    const result = new Map<string, { assignment: AssetMediaRow; file: MediaFileRow }[]>();

    for (const row of inShownLanguage(await this.repository.listAssignmentsOfAssets(db, assetIds, "TRACK"))) {
      result.set(row.assignment.assetId, [...(result.get(row.assignment.assetId) ?? []), row]);
    }

    return result;
  }

  /**
   * Ends every picture assignment of an asset deleted for good (delete hook of the assets kernel);
   * the files stay, like on `detach`.
   */
  async detachAllOfAsset(scope: ActionScope, assetId: string): Promise<void> {
    for (const { assignment } of await this.repository.listAssignmentsOfAsset(scope.tx, assetId)) {
      await scope.softDelete(this.trackedAssignment, assignment.id);
    }
  }

  /** Removes the assignment only; the file stays. Also works on archived assets. */
  async detach(scope: ActionScope, params: AssignmentPath): Promise<void> {
    const assignment = await this.repository.findAssignmentById(scope.tx, params.assignmentId);

    if (!assignment) {
      throw new NotFoundError("Assignment not found");
    }

    this.assertAssignmentOfPath(assignment, params);

    await scope.softDelete(this.trackedAssignment, assignment.id);
  }

  // ---------------------------------------------------------------------------
  // Internals
  // ---------------------------------------------------------------------------

  private async clearPrimary(
    scope: ActionScope,
    { assetId, role, language }: Pick<AssetMediaRow, "assetId" | "role" | "language">,
    exceptId?: string,
  ): Promise<void> {
    const primary = await this.repository.findPrimaryAssignment(scope.tx, {
      assetId,
      role,
      language,
      ...(exceptId ? { exceptId } : {}),
    });

    if (primary) {
      await scope.change(this.trackedAssignment, primary.id, () => ({
        set: { isPrimary: false },
      }));
    }
  }

  private assertNotArchived(asset: AssetRow): void {
    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Media of archived assets cannot be modified", {
        assetId: asset.id,
      });
    }
  }

  private assertAssignmentOfPath(assignment: AssetMediaRow, path: AssignmentPath): void {
    if (assignment.campaignId !== path.campaignId || assignment.assetId !== path.assetId) {
      throw new NotFoundError("Assignment not found");
    }
  }

  private async withConstraintErrors<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      const code = findPgErrorCode(error);

      if (code === "23505") {
        throw new ConflictError("This assignment or primary file already exists");
      }

      if (code === "23503") {
        throw new NotFoundError("Referenced asset or file not found");
      }

      throw error;
    }
  }
}

/** The variant a request names; without one the original. */
export function variantKindOf(
  variant: "thumbnail" | "display" | undefined,
): MediaVariantRow["kind"] | undefined {
  return variant === "thumbnail" ? "THUMBNAIL" : variant === "display" ? "DISPLAY" : undefined;
}

function contentDisposition(file: MediaFileRow, mimeType: string): string {
  const inline = mimeType.startsWith("image/") ? "inline" : "attachment";

  return `${inline}; filename="${normalizeFilename(file.originalName)}"`;
}

/** Headers for content the API streams itself; `cache-control` comes from the route's policy. */
export function streamedContentHeaders(target: MediaContentTarget): Record<string, string> {
  return {
    "content-type": target.mimeType,
    "content-length": String(target.sizeBytes),
    "content-disposition": target.disposition,
    etag: `"${target.etag}"`,
    "x-content-type-options": "nosniff",
  };
}

/** Only audio files are tracks: a playlist or sound plays what it holds. */
function assertRoleFitsFile(role: AssetMediaRow["role"], file: MediaFileRow): void {
  if (role === "TRACK" && !file.mimeType.startsWith("audio/")) {
    throw new ConflictError("Only audio files can be tracks", { reason: "notAudio" });
  }
}
