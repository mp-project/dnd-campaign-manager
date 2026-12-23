import { type SQL, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { ZodType } from "zod";
import type { ContentTextFields } from "#core/content/contentTexts";
import type { ContentViewer } from "#core/content/viewer";
import type { AppDatabase } from "#core/db/pool";
import type { RequestContext } from "#core/http/requestContext";
import type { ActionScope } from "#core/history/types";
import type { AssetRow, AssetsRepository } from "#src/modules/assets/domain/repository/AssetsRepository";
import { CAMPAIGN_REVERTIBLE_ASSET_ACTIONS } from "#src/modules/assets/history/TrackedAsset";

/**
 * Supplies asset ids a player may see in a campaign (e.g. content shares, own characters).
 * Players see nothing unless at least one provider grants visibility.
 *
 * `visibleIds` is a select of one column `id` (uuid or text). It runs nothing itself: every
 * provider becomes part of one query per request (`accessFor`). Ids read from stored JSON go
 * through `AssetsService.campaignAssetsAmong`, so a damaged definition matches nothing instead of
 * breaking reads.
 */
export type AssetVisibilityProvider = {
  name: string;
  visibleIds(input: VisibilityInput): SQL;
  /**
   * False: what it grants is readable one by one (`ContentAccess.allows`, `require`) but never
   * listed, counted, searched or filtered into lists: content lying open on the players' board
   * without being released or shared.
   */
  listed?: false;
};

type VisibilityInput = { campaignId: string; actorId: string };

/**
 * Lets other modules forbid archiving, for example while an asset is still in use. Runs at the end
 * of every action that archived the asset (undoing and restoring included), after the reference
 * index holds the action's final state, in its transaction; it may only use `db`. Throws to
 * reject the whole action.
 */
export type AssetArchiveGuard = {
  name: string;
  /** `context` is the actor of the action; a refusal names only what it may read. */
  assertCanArchive(asset: AssetRow, db: AppDatabase, context: RequestContext): Promise<void>;
};

/**
 * Lets other modules forbid deleting an asset for good (`AssetsService.deleteBase`): deleting is
 * only allowed while nothing uses, links or refers to it, archived content included, since that
 * could be restored. Runs before the asset is deleted, in the action's transaction; may only use
 * `db`. Throws (409 with `details.blockingUsages`) to reject the whole action.
 */
export type AssetDeleteGuard = {
  name: string;
  /** `context` is the actor of the action; a refusal names only what it may read. */
  assertCanDelete(asset: AssetRow, db: AppDatabase, context: RequestContext): Promise<void>;
};

/**
 * Ends what belongs to an asset that is deleted for good (`deleteBase`), for example its picture
 * assignments, in the same action after the delete guards let it go; tracked rows through `scope`.
 */
export type AssetDeleteHook = {
  name: string;
  onDelete(scope: ActionScope, asset: AssetRow): Promise<void>;
};

/**
 * Lets the module owning an asset type clean up when one of its assets stops being active, by draft
 * or by archive, for example by ending what only makes sense for active content. Runs in the same
 * transaction with the asset locked, on every path: direct changes, undoing and restoring; the archive
 * guards follow at the end of the action and roll it back if they refuse. May only use `db`.
 */
export type AssetDeactivateHook = {
  name: string;
  onDeactivate(asset: AssetRow, db: AppDatabase): Promise<void>;
};

/** A table whose rows belong to an asset each. */
export type ContentTable = PgTable & { id: PgColumn; assetId: PgColumn; deletedAt: PgColumn };

/** A place in stored content that refers to another asset. */
export type ContentReference = {
  assetId: string;
  path: readonly (string | number)[];
  /** What kind of reference, e.g. `SUPERSEDES`; usages show it as `<source type>_<kind>`. */
  kind: string;
  /** Properties the target must not have (see `ContentTypeDefinition.properties`). */
  forbids?: readonly string[] | undefined;
  /**
   * The source depends on the target's content, like a subclass on its class: whenever an action
   * changes the target's content, the kernel verifies the source (if not archived) again at the
   * end of the action (`verifyDependents` of its type), so a change to the target can't break it.
   */
  dependent?: boolean | undefined;
};

/** Something content is or does that a reference may forbid, e.g. raising ability scores. */
export type ContentProperty = {
  code: string;
  /** Completes "Referring content forbids that this asset …", e.g. "raises ability scores". */
  phrase: string;
};

/** How a module shows its content to players: for shares and previews. */
type ContentPlayerView = {
  /** Player response of the module; use `z.object` to drop extra fields, `z.strictObject` to fail. */
  schema: ZodType;
  /**
   * `readerIds`: the players the view is for: the reading player, or for an editor's preview the
   * share's players (maybe none). Content that depends on what else a reader may see shows only
   * what every one of them sees.
   */
  load(
    input: { campaignId: string; assetId: string; readerIds: readonly string[] },
    db: AppDatabase,
  ): Promise<unknown>;
};

/**
 * Builds the edit routes of assets of the type, for all assets of one request at once, so the
 * module can look up its own ids in one query. `campaignId` null asks for global content (see
 * `editRoutePrefix` from `#core/content/editRoutes`). Assets without a route are left out.
 */
export type ContentEditRoutes = (
  input: { campaignId: string | null; assetIds: readonly string[] },
  db: AppDatabase,
) => ReadonlyMap<string, string> | Promise<ReadonlyMap<string, string>>;

/**
 * How players get content of the type. `RULE` (features, classes, spells …): global content is
 * there for every campaign of a fitting ruleset, custom content once released to the players of
 * its campaign. `STORY` (locations, NPCs …): revealed through content shares, so it needs a
 * player view; `assertShareable` may refuse single assets.
 */
type ContentKind =
  | {
      kind: "RULE";
      playerView?: ContentPlayerView;
      /**
       * Content released together with another (species variants with their species): the type's
       * custom assets of the campaign that count as released, as a select of `id`, instead of
       * each asset's own release. The rule should still require the asset's own release, which
       * then says "goes with it" (false: game master only).
       */
      releasedWith?(campaignId: string): SQL;
    }
  | {
      kind: "STORY";
      playerView: ContentPlayerView;
      assertShareable?(asset: AssetRow, db: AppDatabase): Promise<void>;
    }
  | { kind: "AUTHORED"; privacy: ContentPrivacy };

/**
 * Content members write themselves (notes): every member may create it, its author may change and
 * archive it (game master and editors too, unless it is private to its author), and the content
 * says itself who reads it, so it is never shared or released.
 */
type ContentPrivacy = {
  /**
   * Asset ids of the type a player reads in the campaign: own content and what its visibility
   * opens. A select of `id`, run as part of the viewer's one access query.
   */
  readableBy(input: { campaignId: string; viewerId: string }): SQL;
  /**
   * Asset ids hidden from the viewer even in the full view: content private to somebody else. A
   * select of `id`, like `readableBy`.
   */
  hiddenFrom(input: { campaignId: string; viewerId: string }): SQL;
  /** The only account that may know the asset exists (its author, while private); null otherwise. */
  privateOwner(asset: AssetRow, db: AppDatabase): Promise<string | null>;
  /**
   * The only account that reads the asset's history; null when the usual rights apply. Wider than
   * `privateOwner`: a player's note keeps its history to its author also once it is shared.
   */
  historyOwner(asset: AssetRow, db: AppDatabase): Promise<string | null>;
  /**
   * The account that writes the asset as its author; without it the account that created it. A
   * character the game master creates for a player is written by that player.
   */
  authorOf?(asset: AssetRow, db: AppDatabase): Promise<string | null>;
  /**
   * The same as `authorOf` for reading: the asset ids of the type the viewer writes as author, a
   * select of `id` run with the viewer's one access query. Required with `authorOf`; without both
   * the author is whoever created the asset.
   */
  authoredBy?(input: { campaignId: string; viewerId: string }): SQL;
};

/**
 * What the module owning an asset type tells the content kernel about it. Only what cannot be
 * derived from elsewhere belongs here (tables, routes and rights already say the rest).
 */
export type ContentTypeDefinition = ContentKind & {
  assetType: AssetRow["assetType"];
  editRoutes: ContentEditRoutes;
  /**
   * The texts a translation may hold in another language besides name and summary: where they lie in
   * the content's row of `table`, or in a row of its own below a name (`parts`: the stat block).
   * Values, codes and links are no texts: they stay the same in every language.
   */
  texts?: { table: ContentTable; fields: ContentTextFields; parts?: Readonly<Record<string, ContentTable>> };
  /**
   * Actions of the module that change the asset (its name, status …). Those who may change the
   * content may also undo them in the history of the asset, next to archiving and restoring.
   */
  revertibleActions?: readonly string[];
  /**
   * The assets the stored content refers to, for archived content as well. The kernel keeps them
   * in `asset_references` at the end of every action, so usages, archive blocking and what is in
   * use come from one query instead of searches in every module. Null when the stored content
   * no longer parses: the index then keeps its rows. Only real references: values
   * that merely look like ids are no references.
   */
  references?(asset: AssetRow, db: AppDatabase): Promise<readonly ContentReference[] | null>;
  /**
   * Content of this type uses what it refers to, like a character its class: archived content it
   * refers to stays readable in the campaign (for those who may read the user) while the user is
   * not archived. Rule content that merely refers to other rules does not count.
   */
  usesContent?: boolean;
  /**
   * Content that uses this type's content (types with `usesContent`, e.g. a character its species
   * variant) doesn't keep it from being archived ("deactivated"): those keep what they have, nobody
   * chooses it anew. Other content referring to it still does.
   */
  archivableWhileUsed?: boolean;
  /**
   * What the content currently is or does that referring content may forbid (`forbids` of its
   * references). The kernel checks it at the end of every action that touched the content, so a
   * change can't break the rules of content that refers to it.
   */
  properties?(asset: AssetRow, db: AppDatabase): Promise<readonly ContentProperty[]>;
  /**
   * Checks the content as it is at the end of an action that touched it (its asset or any row
   * whose history root is the asset), in the transaction of the action: references, unique codes
   * and every other rule that spans several rows. Runs for every action, undoing and restoring
   * included, and not for archived content, which keeps nothing from changing. Also runs when an
   * action changes content this one depends on (`ContentReference.dependent`), unless
   * `verifyDependents` is given. Throws an AppError.
   */
  verify?(asset: AssetRow, db: AppDatabase): Promise<void>;
  /**
   * Checks non-archived content of this type after an action changed content it depends on
   * (`ContentReference.dependent`), all sources of one action at once. Only the rules against what
   * it depends on belong here: an unrelated issue of the source must not block the change to the
   * target. Without it the kernel runs `verify` for each source. `context` is the action's actor: a
   * refusal names only the sources it reads (`AssetsService.readableAmong`).
   */
  verifyDependents?(sources: readonly AssetRow[], db: AppDatabase, context: RequestContext): Promise<void>;
  /**
   * Groups within the type the search names and filters by (notes: their category, so "Lore" can be
   * a section of its own). `of` names the group of each asset, `where` is the condition on `assets`
   * for one group (false for an unknown one).
   */
  searchFacets?: {
    of(assetIds: readonly string[], db: AppDatabase): Promise<ReadonlyMap<string, string>>;
    where(facet: string): SQL;
  };
};

type AssetType = AssetRow["assetType"];

/**
 * Every content type and kernel extension other modules register with assets (types, visibility
 * providers, archive guards, deactivate hooks), and what follows from them: which types are
 * released, authored or use content, and which actions campaigns may undo in the asset history.
 * Release, shares, edit routes, undo rights, references and checks all read it from here.
 */
export class ContentTypeRegistry {
  private readonly types = new Map<AssetType, ContentTypeDefinition>();
  private readonly visibilityProviders: AssetVisibilityProvider[] = [];
  private readonly archiveGuards: AssetArchiveGuard[] = [];
  private readonly deleteGuards: AssetDeleteGuard[] = [];
  private readonly deleteHooks: AssetDeleteHook[] = [];
  private readonly deactivateHooks: AssetDeactivateHook[] = [];
  private readonly releasableTypes = new Set<AssetType>();
  /** Released types whose release follows other content (`releasedWith`). */
  private readonly releasedWith = new Map<AssetType, (campaignId: string) => SQL>();
  /** Actions campaigns may undo in the history of an asset; read by the tracked asset. */
  readonly campaignRevertibleActions = new Set<string>(CAMPAIGN_REVERTIBLE_ASSET_ACTIONS);

  constructor(private readonly repository: AssetsRepository) {}

  /** The one registration of a content type (see `ContentTypeDefinition`). */
  register(type: ContentTypeDefinition): void {
    if (this.types.has(type.assetType)) {
      throw new Error(`Content type '${type.assetType}' is already registered`);
    }

    if (type.kind === "RULE") {
      if (type.releasedWith) this.releasedWith.set(type.assetType, type.releasedWith);
      this.enableRelease(type.assetType);
    }

    if (type.kind === "AUTHORED") {
      const { privacy } = type;
      if (!privacy.authorOf !== !privacy.authoredBy) {
        throw new Error(`Content type '${type.assetType}' needs both authorOf and authoredBy, or neither`);
      }
      this.registerVisibilityProvider({
        name: `authored:${type.assetType}`,
        visibleIds: (input) => privacy.readableBy({ campaignId: input.campaignId, viewerId: input.actorId }),
      });
    }

    for (const action of type.revertibleActions ?? []) {
      this.campaignRevertibleActions.add(action);
    }

    this.types.set(type.assetType, type);
  }

  get(assetType: AssetType): ContentTypeDefinition | undefined {
    return this.types.get(assetType);
  }

  /** Types whose content belongs to the campaign, not to the member who wrote it. */
  sharedTypes(): AssetType[] {
    return [...this.types.values()].filter((type) => type.kind !== "AUTHORED").map((type) => type.assetType);
  }

  /** Types that report references, for rebuilding the reference index. */
  referencingTypes(): AssetType[] {
    return [...this.types.values()].filter((type) => type.references).map((type) => type.assetType);
  }

  registerVisibilityProvider(provider: AssetVisibilityProvider): void {
    if (this.visibilityProviders.some((existing) => existing.name === provider.name)) {
      throw new Error(`Asset visibility provider '${provider.name}' is already registered`);
    }

    this.visibilityProviders.push(provider);
  }

  registerArchiveGuard(guard: AssetArchiveGuard): void {
    if (this.archiveGuards.some((existing) => existing.name === guard.name)) {
      throw new Error(`Asset archive guard '${guard.name}' is already registered`);
    }

    this.archiveGuards.push(guard);
  }

  registerDeleteGuard(guard: AssetDeleteGuard): void {
    if (this.deleteGuards.some((existing) => existing.name === guard.name)) {
      throw new Error(`Asset delete guard '${guard.name}' is already registered`);
    }

    this.deleteGuards.push(guard);
  }

  registerDeleteHook(hook: AssetDeleteHook): void {
    if (this.deleteHooks.some((existing) => existing.name === hook.name)) {
      throw new Error(`Asset delete hook '${hook.name}' is already registered`);
    }

    this.deleteHooks.push(hook);
  }

  registerDeactivateHook(hook: AssetDeactivateHook): void {
    if (this.deactivateHooks.some((existing) => existing.name === hook.name)) {
      throw new Error(`Asset deactivate hook '${hook.name}' is already registered`);
    }

    this.deactivateHooks.push(hook);
  }

  async runArchiveGuards(asset: AssetRow, db: AppDatabase, context: RequestContext): Promise<void> {
    for (const guard of this.archiveGuards) {
      await guard.assertCanArchive(asset, db, context);
    }
  }

  async runDeleteGuards(asset: AssetRow, db: AppDatabase, context: RequestContext): Promise<void> {
    for (const guard of this.deleteGuards) {
      await guard.assertCanDelete(asset, db, context);
    }
  }

  async runDeleteHooks(scope: ActionScope, asset: AssetRow): Promise<void> {
    for (const hook of this.deleteHooks) {
      await hook.onDelete(scope, asset);
    }
  }

  async runDeactivateHooks(asset: AssetRow, db: AppDatabase): Promise<void> {
    for (const hook of this.deactivateHooks) {
      await hook.onDeactivate(asset, db);
    }
  }

  isReleasable(assetType: AssetType): boolean {
    return this.releasableTypes.has(assetType);
  }

  /** Every registered rule type (`RULE`). */
  ruleTypes(): AssetType[] {
    return [...this.releasableTypes];
  }

  /** The type of the asset lets members write their own content of it (`AUTHORED`). */
  isAuthored(assetType: AssetType): boolean {
    return this.types.get(assetType)?.kind === "AUTHORED";
  }

  authoredTypes(): Set<AssetType> {
    return new Set([...this.types.values()].filter((type) => type.kind === "AUTHORED").map((type) => type.assetType));
  }

  /** Types whose references keep archived content in use. */
  usingTypes(): Set<AssetType> {
    return new Set(
      [...this.types.values()].filter((type) => type.usesContent).map((type) => type.assetType),
    );
  }

  /** The only account that reads the asset's history (`ContentPrivacy.historyOwner`); null otherwise. */
  async historyOwnerOf(asset: AssetRow, db: AppDatabase): Promise<string | null> {
    const type = this.types.get(asset.assetType);
    return type?.kind === "AUTHORED" ? type.privacy.historyOwner(asset, db) : null;
  }

  /** The account writing an authored asset as its author (`ContentPrivacy.authorOf`, else its creator). */
  async authorOf(asset: AssetRow, db: AppDatabase): Promise<string | null> {
    const type = this.types.get(asset.assetType);
    return type?.kind === "AUTHORED" && type.privacy.authorOf ? type.privacy.authorOf(asset, db) : asset.createdBy;
  }

  /** The only account that may know the asset (a private note's author); null otherwise. */
  async privateOwnerOf(asset: AssetRow, db: AppDatabase): Promise<string | null> {
    const type = this.types.get(asset.assetType);
    return type?.kind === "AUTHORED" ? type.privacy.privateOwner(asset, db) : null;
  }

  /** What the providers grant the viewer, one select of `id` each (players only). */
  visibilityParts(viewer: Pick<ContentViewer, "campaignId" | "actorId">, listed = true): SQL[] {
    return this.visibilityProviders
      .filter((provider) => (provider.listed ?? true) === listed)
      .map((provider) => provider.visibleIds({ campaignId: viewer.campaignId, actorId: viewer.actorId }));
  }

  /** Authored types whose author is not simply the creator (`ContentPrivacy.authoredBy`). */
  authoredByTypes(): ReadonlySet<AssetType> {
    return new Set(
      [...this.types.values()].flatMap((type) =>
        type.kind === "AUTHORED" && type.privacy.authoredBy ? [type.assetType] : [],
      ),
    );
  }

  /** The viewer's own assets of those types, one select of `id` each. */
  authoredByParts(viewer: Pick<ContentViewer, "actorId" | "campaignId">): SQL[] {
    return [...this.types.values()].flatMap((type) =>
      type.kind === "AUTHORED" && type.privacy.authoredBy
        ? [type.privacy.authoredBy({ campaignId: viewer.campaignId, viewerId: viewer.actorId })]
        : [],
    );
  }

  /** What is private to somebody else than the viewer, one select of `id` per authored type. */
  hiddenParts(viewer: Pick<ContentViewer, "actorId" | "campaignId">): SQL[] {
    return [...this.types.values()].flatMap((type) =>
      type.kind === "AUTHORED"
        ? [type.privacy.hiddenFrom({ campaignId: viewer.campaignId, viewerId: viewer.actorId })]
        : [],
    );
  }

  /** The search group of each asset of the hits, for the types that have groups (`searchFacets`). */
  async searchFacetsOf(
    hits: readonly { id: string; assetType: AssetType }[],
    db: AppDatabase,
  ): Promise<Map<string, string>> {
    const facets = new Map<string, string>();

    for (const [assetType, type] of this.types) {
      const ids = hits.filter((hit) => hit.assetType === assetType).map((hit) => hit.id);

      if (type.searchFacets && ids.length > 0) {
        for (const [id, facet] of await type.searchFacets.of(ids, db)) facets.set(id, facet);
      }
    }

    return facets;
  }

  /** The condition for one search group of a type; null when the type has no groups. */
  searchFacetWhere(assetType: AssetType, facet: string): SQL | null {
    return this.types.get(assetType)?.searchFacets?.where(facet) ?? null;
  }

  /**
   * Released active custom rule content of the campaign, as a select of `id`: by each asset's
   * own release, or by the rule of its type (`releasedWith`).
   */
  private releasedIds(campaignId: string): SQL {
    const own = this.repository.releasedIdsQuery(campaignId, [...this.releasedWith.keys()]);
    const parts = [own, ...[...this.releasedWith.values()].map((query) => query(campaignId))];
    return sql.join(
      parts.map((part) => sql`(${part})`),
      sql` union `,
    );
  }

  /** Released active custom rule content is visible to every player of its campaign. */
  private enableRelease(assetType: AssetType): void {
    if (this.releasableTypes.size === 0) {
      this.registerVisibilityProvider({
        name: "released",
        visibleIds: (input) => this.releasedIds(input.campaignId),
      });
    }

    this.releasableTypes.add(assetType);
  }
}
