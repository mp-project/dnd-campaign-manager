import { and, eq, inArray, ne, not, notInArray, or, sql, type SQL } from "drizzle-orm";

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

  /** Ids of the assets the viewer may read for this purpose; one query for the ruleset check. */
  async readableIds(
    purpose: ContentReadPurpose,
    items: readonly AssetRow[],
    db: AppDatabase = this.deps.db,
  ): Promise<Set<string>> {
    const needsRuleset = items.filter((asset) => this.needsRulesetCheck(purpose, asset));
    const compatible = await this.deps.repository.listCompatibleIds(
      db,
      needsRuleset.map((asset) => asset.id),
      this.viewer.rulesetId,
    );

    return new Set(
      items
        .filter((asset) => this.decide(purpose, asset, compatible.has(asset.id)))
        .map((asset) => asset.id),
    );
  }

  async filter(
    purpose: ContentReadPurpose,
    items: readonly AssetRow[],
    db: AppDatabase = this.deps.db,
  ): Promise<AssetRow[]> {
    const readable = await this.readableIds(purpose, items, db);

    return items.filter((asset) => readable.has(asset.id));
  }

  async allows(
    purpose: ContentReadPurpose,
    asset: AssetRow,
    db: AppDatabase = this.deps.db,
  ): Promise<boolean> {
    return (await this.readableIds(purpose, [asset], db)).has(asset.id);
  }

  /** Throws `NotFoundError` with `message` unless the viewer may read the asset. */
  async require(
    purpose: ContentReadPurpose,
    asset: AssetRow | null | undefined,
    message = "Asset not found",
    db: AppDatabase = this.deps.db,
  ): Promise<AssetRow> {
    if (!asset || !(await this.allows(purpose, asset, db))) {
      throw new NotFoundError(message);
    }

    return asset;
  }

  /**
   * Why the viewer can't read a referenced asset (`READ`), as `UnavailableReason`: only what they
   * may know. Archived content the viewer could read before (full view, global content, content
   * shared or released to them) is `ARCHIVED`; the campaign's own active rule content a player
   * lacks the release of is `NOT_RELEASED`; everything else, gone ones included, `UNAVAILABLE`.
   * Ask only for assets `readableIds` left out.
   */
  unavailableReason(
    asset: AssetRow | null | undefined,
    isReleasable: (assetType: AssetRow["assetType"]) => boolean,
  ): UnavailableReason {
    if (
      !asset ||
      this.hiddenAssetIds.has(asset.id) ||
      (asset.scope === "CAMPAIGN" && asset.campaignId !== this.viewer.campaignId)
    ) {
      return "UNAVAILABLE";
    }

    if (asset.status === "ARCHIVED") {
      return this.isFullView || asset.scope === "SYSTEM" || this.visibleAssetIds.has(asset.id)
        ? "ARCHIVED"
        : "UNAVAILABLE";
    }

    if (
      !this.isFullView &&
      asset.scope === "CAMPAIGN" &&
      asset.status === "ACTIVE" &&
      isReleasable(asset.assetType)
    ) {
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

    return [...(await this.readableIds("MANAGE", candidates, db))];
  }

  /** The same decision as a condition on `assets`, for lists, counts and search. */
  where(purpose: ContentReadPurpose, db: AppDatabase = this.deps.db): SQL {
    const hidden = this.hiddenAssetIds.size > 0 ? notInArray(assets.id, [...this.hiddenAssetIds]) : undefined;

    return and(this.visibleWhere(purpose, db), hidden) as SQL;
  }

  private visibleWhere(purpose: ContentReadPurpose, db: AppDatabase): SQL {
    const own = and(eq(assets.scope, "CAMPAIGN"), eq(assets.campaignId, this.viewer.campaignId));
    const global = eq(assets.scope, "SYSTEM");
    const inUse = this.idsIn(this.inUseAssetIds);
    const archivedInUse = and(eq(assets.status, "ARCHIVED"), inUse) as SQL;
    const offered = this.deps.repository.compatibleWith(db, this.viewer.rulesetId);

    if (!this.isFullView) {
      const visible = and(eq(assets.status, "ACTIVE"), this.idsIn(this.visibleAssetIds));
      const ownForPlayer = and(own, or(visible, archivedInUse)) as SQL;

      const authoredByViewer = this.ownAuthoredWhere();

      if (purpose === "MANAGE") {
        return or(ownForPlayer, authoredByViewer) as SQL;
      }

      const globalActive = and(eq(assets.status, "ACTIVE"), offered);

      return or(
        ownForPlayer,
        authoredByViewer,
        and(global, or(globalActive, and(archivedInUse, offered))),
      ) as SQL;
    }

    if (purpose === "MANAGE") {
      return own as SQL;
    }

    if (purpose === "CATALOG") {
      return or(
        and(own, or(inArray(assets.status, ["DRAFT", "ACTIVE"]), archivedInUse)),
        and(global, offered, or(eq(assets.status, "ACTIVE"), archivedInUse)),
      ) as SQL;
    }

    return or(
      own,
      this.viewer.isAdmin ? global : and(global, ne(assets.status, "DRAFT"), offered),
    ) as SQL;
  }

  /**
   * What a search in the campaign may find: what the viewer reads (`READ`) apart from archived
   * content, and global content only where it fits the campaign ruleset (for administrators too,
   * who otherwise read every global asset).
   */
  searchWhere(db: AppDatabase = this.deps.db): SQL {
    return and(
      this.where("READ", db),
      ne(assets.status, "ARCHIVED"),
      or(ne(assets.scope, "SYSTEM"), this.deps.repository.compatibleWith(db, this.viewer.rulesetId)),
    ) as SQL;
  }

  /**
   * `where` for a list with the usual filters of the list routes: `scope` and `status` as asked.
   * Management lists of the full view leave archived content out unless it is asked for.
   */
  listWhere(
    purpose: ContentReadPurpose,
    filter: { scope?: AssetRow["scope"] | undefined; status?: AssetRow["status"] | undefined } = {},
    db: AppDatabase = this.deps.db,
  ): SQL {
    // Players' own authored content is managed like the full view's: archived only on request.
    const defaultStatus =
      purpose !== "MANAGE"
        ? undefined
        : this.isFullView
          ? ne(assets.status, "ARCHIVED")
          : not(and(eq(assets.status, "ARCHIVED"), this.ownAuthoredWhere()) as SQL);

    return and(
      this.where(purpose, db),
      filter.scope ? eq(assets.scope, filter.scope) : undefined,
      filter.status ? eq(assets.status, filter.status) : defaultStatus,
    ) as SQL;
  }

  /**
   * The rules behind `where`, for rows already loaded. `compatible` says whether a global asset
   * fits the campaign ruleset; it is only looked up where it matters.
   */
  private decide(purpose: ContentReadPurpose, asset: AssetRow, compatible: boolean): boolean {
    if (this.hiddenAssetIds.has(asset.id)) {
      return false;
    }

    if (asset.scope === "CAMPAIGN" && asset.campaignId !== this.viewer.campaignId) {
      return false;
    }

    // The full view decides below like for every other content; the player view reads own authored
    // content in every status, like the SQL's `ownAuthoredWhere`.
    if (!this.isFullView && this.isOwnAuthored(asset)) {
      return true;
    }

    if (purpose === "MANAGE" && asset.scope !== "CAMPAIGN") {
      return false;
    }

    if (asset.scope === "SYSTEM" && this.needsRulesetCheck(purpose, asset)) {
      if (asset.status === "DRAFT" || !compatible) {
        return false;
      }
    }

    if (asset.status === "ARCHIVED" && (purpose === "CATALOG" || !this.isFullView)) {
      return this.inUseAssetIds.has(asset.id);
    }

    if (!this.isFullView) {
      return (
        asset.status === "ACTIVE" &&
        (asset.scope === "SYSTEM" || this.visibleAssetIds.has(asset.id))
      );
    }

    return true;
  }

  /** Administrators read every global asset; in the catalog the campaign ruleset counts for all. */
  private needsRulesetCheck(purpose: ContentReadPurpose, asset: AssetRow): boolean {
    return asset.scope === "SYSTEM" && (purpose === "CATALOG" || !this.viewer.isAdmin);
  }

  private idsIn(ids: ReadonlySet<string>): SQL {
    return ids.size > 0 ? inArray(assets.id, [...ids]) : NEVER;
  }
}
