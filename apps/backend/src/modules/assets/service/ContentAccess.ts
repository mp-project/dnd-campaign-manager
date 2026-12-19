import { and, eq, inArray, isNull, ne, not, notInArray, or, sql, type SQL } from "drizzle-orm";

import type { ContentLanguage } from "#core/content/language";
import type { ContentReadPurpose } from "#core/content/access";
import type { UnavailableReason } from "#core/content/unavailable";
import type { ContentViewer } from "#core/content/viewer";
import type { AppDatabase } from "#core/db/pool";
import { NotFoundError } from "#core/error/http/index";
import { assets } from "#src/modules/assets/domain/entities/AssetsTable";
import type {
  AssetRow,
  AssetsRepository,
} from "#src/modules/assets/domain/repository/AssetsRepository";

type ContentAccessDeps = { db: AppDatabase; repository: AssetsRepository };

const NEVER: SQL = sql`false`;

/**
 * The one decision who may read which content of a campaign, for one request. Built by
 * `AssetsService.access`, which loads the grants once: the assets shared or released to a player
 * (`visibleAssetIds`) and the archived ones the campaign still uses (`inUseAssetIds`). Every read
 * path asks it instead of combining status, scope and grants itself; see `ContentReadPurpose`.
 *
 * Whatever the viewer may not read is reported as missing (404), so ids of hidden content leak
 * nothing.
 */
const NO_IDS: ReadonlySet<string> = new Set();
const NO_TYPES: ReadonlySet<AssetRow["assetType"]> = new Set();

/** Content in one of the languages, and content that names none (it isn't known to be in another). */
function languageWhere(language: readonly ContentLanguage[] | undefined): SQL | undefined {
  return language?.length ? or(inArray(assets.language, [...language]), isNull(assets.language)) : undefined;
}

export class ContentAccess {
  constructor(
    readonly viewer: ContentViewer,
    readonly visibleAssetIds: ReadonlySet<string>,
    readonly inUseAssetIds: ReadonlySet<string>,
    private readonly deps: ContentAccessDeps,
    private readonly authored: {
      /** Content private to somebody else (`ContentPrivacy.hiddenFrom`): never readable, in any view. */
      hiddenAssetIds?: ReadonlySet<string>;
      /** Types members write themselves (`AUTHORED`): authors read their own in every status. */
      types?: ReadonlySet<AssetRow["assetType"]>;
      /** Of those, the types whose author is not the creator (a character's player) … */
      authoredByTypes?: ReadonlySet<AssetRow["assetType"]>;
      /** … and the viewer's own assets of them (`ContentPrivacy.authoredBy`). */
      ownAssetIds?: ReadonlySet<string>;
    } = {},
  ) {}

  get hiddenAssetIds(): ReadonlySet<string> {
    return this.authored.hiddenAssetIds ?? NO_IDS;
  }

  /** The viewer wrote the asset, of a type members write themselves: they may change it. */
  isOwnAuthored(asset: Pick<AssetRow, "id" | "assetType" | "createdBy" | "campaignId">): boolean {
    if (!(this.authored.types?.has(asset.assetType) ?? false) || asset.campaignId !== this.viewer.campaignId) {
      return false;
    }

    return this.authored.authoredByTypes?.has(asset.assetType)
      ? (this.authored.ownAssetIds?.has(asset.id) ?? false)
      : asset.createdBy === this.viewer.actorId;
  }

  /** `isOwnAuthored` as a condition on `assets`. */
  private ownAuthoredWhere(): SQL {
    const special = this.authored.authoredByTypes ?? NO_TYPES;
    const byCreator = [...(this.authored.types ?? NO_TYPES)].filter((type) => !special.has(type));
    const parts: SQL[] = [];

    if (byCreator.length > 0) {
      parts.push(
        and(
          eq(assets.scope, "CAMPAIGN"),
          eq(assets.campaignId, this.viewer.campaignId),
          eq(assets.createdBy, this.viewer.actorId),
          inArray(assets.assetType, byCreator),
        ) as SQL,
      );
    }

    const own = this.authored.ownAssetIds ?? NO_IDS;

    if (special.size > 0 && own.size > 0) {
      parts.push(
        and(
          eq(assets.scope, "CAMPAIGN"),
          eq(assets.campaignId, this.viewer.campaignId),
          inArray(assets.assetType, [...special]),
          inArray(assets.id, [...own]),
        ) as SQL,
      );
    }

    return parts.length === 0 ? NEVER : parts.length === 1 ? (parts[0] as SQL) : (or(...parts) as SQL);
  }

  get isFullView(): boolean {
    return this.viewer.view === "FULL";
  }

  /** Ids of the assets the viewer may read for this purpose. */
  async readableIds(
    purpose: ContentReadPurpose,
    items: readonly AssetRow[],
  ): Promise<Set<string>> {
    return new Set(items.filter((asset) => this.decide(purpose, asset)).map((asset) => asset.id));
  }

  async filter(
    purpose: ContentReadPurpose,
    items: readonly AssetRow[],
  ): Promise<AssetRow[]> {
    const readable = await this.readableIds(purpose, items);

    return items.filter((asset) => readable.has(asset.id));
  }

  async allows(
    purpose: ContentReadPurpose,
    asset: AssetRow,
  ): Promise<boolean> {
    return (await this.readableIds(purpose, [asset])).has(asset.id);
  }

  /** Throws `NotFoundError` with `message` unless the viewer may read the asset. */
  async require(
    purpose: ContentReadPurpose,
    asset: AssetRow | null | undefined,
    message = "Asset not found",
  ): Promise<AssetRow> {
    if (!asset || !(await this.allows(purpose, asset))) {
      throw new NotFoundError(message);
    }

    return asset;
  }

  /**
   * Why the viewer can't read a referenced asset (`READ`), as `UnavailableReason`: only what they
   * may know. Archived content the viewer could read before (full view, content shared or released
   * to them) is `ARCHIVED`; the campaign's own active rule content a player lacks the release of is
   * `NOT_RELEASED`; everything else, gone ones included, `UNAVAILABLE`.
   * Ask only for assets `readableIds` left out.
   */
  unavailableReason(
    asset: AssetRow | null | undefined,
    isReleasable: (assetType: AssetRow["assetType"]) => boolean,
  ): UnavailableReason {
    if (!asset || this.hiddenAssetIds.has(asset.id) || !this.isOwnCampaign(asset)) {
      return "UNAVAILABLE";
    }

    if (asset.status === "ARCHIVED") {
      return this.isFullView || this.visibleAssetIds.has(asset.id)
        ? "ARCHIVED"
        : "UNAVAILABLE";
    }

    if (!this.isFullView && asset.status === "ACTIVE" && isReleasable(asset.assetType)) {
      // Not released to the player: by its own release, or by the content it is released with.
      return "NOT_RELEASED";
    }

    return "UNAVAILABLE";
  }

  /**
   * Ids of the campaign's own assets a player may read (`MANAGE`): those granted to them and
   * archived ones in use. For the full view, which reads all of them, use `where` instead.
   */
  async listReadableOwnIds(db: AppDatabase = this.deps.db): Promise<string[]> {
    const candidates = await this.deps.repository.findByIds(db, [
      ...new Set([...this.visibleAssetIds, ...this.inUseAssetIds]),
    ]);

    return [...(await this.readableIds("MANAGE", candidates))];
  }

  /** The same decision as a condition on `assets`, for lists, counts and search. */
  where(purpose: ContentReadPurpose): SQL {
    const hidden = this.hiddenAssetIds.size > 0 ? notInArray(assets.id, [...this.hiddenAssetIds]) : undefined;

    return and(this.visibleWhere(purpose), hidden) as SQL;
  }

  /** Only the campaign's own content: global content reaches a campaign as a copy (the official package). */
  private visibleWhere(purpose: ContentReadPurpose): SQL {
    const own = and(eq(assets.scope, "CAMPAIGN"), eq(assets.campaignId, this.viewer.campaignId)) as SQL;
    const archivedInUse = and(eq(assets.status, "ARCHIVED"), this.idsIn(this.inUseAssetIds)) as SQL;

    if (!this.isFullView) {
      const visible = and(eq(assets.status, "ACTIVE"), this.idsIn(this.visibleAssetIds));

      return or(and(own, or(visible, archivedInUse)), this.ownAuthoredWhere()) as SQL;
    }

    if (purpose === "CATALOG") {
      return and(own, or(inArray(assets.status, ["DRAFT", "ACTIVE"]), archivedInUse)) as SQL;
    }

    return own;
  }

  /** What a search in the campaign may find: what the viewer reads (`READ`) apart from archived content, in the languages asked for. */
  searchWhere(language?: readonly ContentLanguage[]): SQL {
    return and(this.where("READ"), ne(assets.status, "ARCHIVED"), languageWhere(language)) as SQL;
  }

  /**
   * `where` for a list with the usual filters of the list routes: `scope`, `status` and `language` as asked.
   * Management lists of the full view leave archived content out unless it is asked for.
   */
  listWhere(
    purpose: ContentReadPurpose,
    filter: { scope?: AssetRow["scope"] | undefined; status?: AssetRow["status"] | undefined; language?: readonly ContentLanguage[] | undefined } = {},
  ): SQL {
    // Players' own authored content is managed like the full view's: archived only on request.
    const defaultStatus =
      purpose !== "MANAGE"
        ? undefined
        : this.isFullView
          ? ne(assets.status, "ARCHIVED")
          : not(and(eq(assets.status, "ARCHIVED"), this.ownAuthoredWhere()) as SQL);

    return and(
      this.where(purpose),
      filter.scope ? eq(assets.scope, filter.scope) : undefined,
      filter.status ? eq(assets.status, filter.status) : defaultStatus,
      languageWhere(filter.language),
    ) as SQL;
  }

  /** The rules behind `where`, for rows already loaded. */
  private decide(purpose: ContentReadPurpose, asset: AssetRow): boolean {
    if (this.hiddenAssetIds.has(asset.id) || !this.isOwnCampaign(asset)) {
      return false;
    }

    // The full view decides below like for every other content; the player view reads own authored
    // content in every status, like the SQL's `ownAuthoredWhere`.
    if (!this.isFullView && this.isOwnAuthored(asset)) {
      return true;
    }

    if (asset.status === "ARCHIVED" && (purpose === "CATALOG" || !this.isFullView)) {
      return this.inUseAssetIds.has(asset.id);
    }

    if (!this.isFullView) {
      return asset.status === "ACTIVE" && this.visibleAssetIds.has(asset.id);
    }

    return true;
  }

  private isOwnCampaign(asset: AssetRow): boolean {
    return asset.scope === "CAMPAIGN" && asset.campaignId === this.viewer.campaignId;
  }

  private idsIn(ids: ReadonlySet<string>): SQL {
    return ids.size > 0 ? inArray(assets.id, [...ids]) : NEVER;
  }
}
