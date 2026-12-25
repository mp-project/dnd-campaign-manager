import { type ResponseAssetLicenseDto, toAssetLicenseResponse } from "#src/modules/assets/domain/dto/AssetLicenseDto";
import type { ContentLanguage } from "#core/content/language";
import type { ContentLicense } from "#core/content/license";
import { GlobalContent } from "#src/modules/assets/kit/GlobalContent";
import type { SQL } from "drizzle-orm";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { assertCampaignWritable, type CampaignWritesPort } from "#core/campaign/campaignWrites";
import type { ContentReadPurpose } from "#core/content/access";
import { type ContentWriteAction, decideContentWrite } from "#core/content/writeAccess";
import {
  campaignRoleOf,
  type ContentViewer,
  contentViewOf,
} from "#core/content/viewer";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthenticatedError,
} from "#core/error/http/index";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import type {
  ActionScope,
  ActionVerifier,
  ChangeResult,
  ListFieldRule,
} from "#core/history/types";
import type { CampaignRole, RequestCampaign, RequestContext } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";
import type { CreateAssetBaseDto } from "#src/modules/assets/domain/dto/CreateAssetDto";
import type { UpdateAssetMetadataDto } from "#src/modules/assets/domain/dto/UpdateAssetDto";
import type {
  AssetRecord,
  AssetRow,
  AssetsRepository,
  StoredAssetReference,
} from "#src/modules/assets/domain/repository/AssetsRepository";
import { createTrackedAsset, type TrackedAsset } from "#src/modules/assets/history/TrackedAsset";
import { AssetTranslationsRepository } from "#src/modules/assets/domain/repository/AssetTranslationsRepository";
import { createTrackedAssetTranslation, type TrackedAssetTranslation } from "#src/modules/assets/history/TrackedAssetTranslation";
import { AssetTranslations } from "#src/modules/assets/service/AssetTranslations";
import { type AssetCommandInput, AssetLifecycle } from "#src/modules/assets/service/AssetLifecycle";
import { ContentAccess } from "#src/modules/assets/service/ContentAccess";
import {
  type AssetArchiveGuard,
  type AssetDeactivateHook,
  type AssetDeleteGuard,
  type AssetDeleteHook,
  type AssetVisibilityProvider,
  type ContentTypeDefinition,
  ContentTypeRegistry,
} from "#src/modules/assets/service/ContentTypeRegistry";
import { ReferenceIndex } from "#src/modules/assets/service/ReferenceIndex";

/** An asset a definition (class, species …) refers to, with where and which types are allowed. */
export type AssetReference = {
  assetId: string;
  path: (string | number)[];
  assetTypes: readonly AssetRow["assetType"][];
};

type AssetReferenceIssue = { path: (string | number)[]; message: string };

/**
 * Shared identity, lifecycle and catalog resolution for all linkable content.
 *
 * Port methods taking an action scope are meant to be called by domain use cases inside their own
 * action; they do not check domain permissions, which remain the caller's responsibility.
 */
export class AssetsService {
  public readonly trackedAsset: TrackedAsset;
  readonly trackedTranslation: TrackedAssetTranslation;
  /** The texts of content in other languages. */
  readonly translations: AssetTranslations;
  /** Registered content types and kernel extensions. */
  private readonly types: ContentTypeRegistry;
  /** `asset_references` and the checks at the end of every action. */
  private readonly references: ReferenceIndex;
  /** Writes of the asset row (create, metadata, archive, restore, tracked lists). */
  private readonly lifecycle: AssetLifecycle;
  /** Verifies the content an action touched, once at its end; registered with the history. */
  readonly contentVerifier: ActionVerifier;

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: AssetsRepository,
    private readonly campaignAccess: CampaignAccessPort,
    /** Read when asked: the campaigns module provides it (none in some unit tests). */
    private readonly campaignWrites: () => CampaignWritesPort | undefined = () => undefined,
    /** The language new content of a campaign starts with (the campaign settings know it). */
    startLanguageOf: (campaignId: string) => Promise<ContentLanguage | null> = async () => null,
  ) {
    const types = new ContentTypeRegistry(repository);

    this.types = types;
    this.trackedAsset = createTrackedAsset({
      repository,
      resolveRole: async (campaignId, actorId, tx) =>
        campaignRoleOf(await campaignAccess.findCampaignRole(campaignId, actorId, tx)),
      campaignRevertibleActions: types.campaignRevertibleActions,
      isReleasable: (assetType) => types.isReleasable(assetType),
      authorOf: async (asset, db) => (types.isAuthored(asset.assetType) ? types.authorOf(asset, db) : null),
      historyOwner: (asset, db) => types.historyOwnerOf(asset, db),
      onDeactivate: (asset, db) => types.runDeactivateHooks(asset, db),
    });
    this.references = new ReferenceIndex(db, transactionManager, repository, types, (context, items, tx) =>
      this.readableAmong(context, items, tx),
    );
    const translationRows = new AssetTranslationsRepository();

    this.trackedTranslation = createTrackedAssetTranslation({
      resolveRole: async (campaignId, actorId, tx) => campaignRoleOf(await campaignAccess.findCampaignRole(campaignId, actorId, tx)),
      authorOf: async (assetId, tx) => {
        const asset = await repository.findById(tx, assetId);

        return asset && types.isAuthored(asset.assetType) ? types.authorOf(asset, tx) : null;
      },
      historyOwner: async (assetId, tx) => {
        const asset = await repository.findById(tx, assetId);

        return asset ? types.historyOwnerOf(asset, tx) : null;
      },
      assertAssetChangeable: async (assetId, tx) => {
        if ((await repository.findById(tx, assetId))?.status === "ARCHIVED") throw new ConflictError("Archived assets cannot be modified");
      },
    });
    this.translations = new AssetTranslations(repository, translationRows, this.trackedTranslation, types);
    this.lifecycle = new AssetLifecycle(repository, this.trackedAsset, campaignAccess, types, this.translations, startLanguageOf);
    this.contentVerifier = this.references.verifier;
  }

  /** Writers of global rule content, registered by the rule modules (see `GlobalContent`). */
  readonly global = new GlobalContent();

  // ---------------------------------------------------------------------------
  // Content types and kernel extensions (see ContentTypeRegistry)
  // ---------------------------------------------------------------------------

  /**
   * The one registration of a content type: what the module tells the kernel about it (see
   * `ContentTypeDefinition`). Release, shares, edit routes, undo rights, references and checks all
   * read it from here.
   */
  registerContentType(type: ContentTypeDefinition): void {
    this.types.register(type);
  }

  getContentType(assetType: AssetRow["assetType"]): ContentTypeDefinition | undefined {
    return this.types.get(assetType);
  }

  isReleasable(assetType: AssetRow["assetType"]): boolean {
    return this.types.isReleasable(assetType);
  }

  registerVisibilityProvider(provider: AssetVisibilityProvider): void {
    this.types.registerVisibilityProvider(provider);
  }

  registerArchiveGuard(guard: AssetArchiveGuard): void {
    this.types.registerArchiveGuard(guard);
  }

  registerDeactivateHook(hook: AssetDeactivateHook): void {
    this.types.registerDeactivateHook(hook);
  }

  registerDeleteGuard(guard: AssetDeleteGuard): void {
    this.types.registerDeleteGuard(guard);
  }

  registerDeleteHook(hook: AssetDeleteHook): void {
    this.types.registerDeleteHook(hook);
  }

  /**
   * Adds a list that another module stores for each asset, tracked as a field of the asset. GMs may
   * undo `action`, next to what they may undo anyway.
   */
  registerTrackedList(field: string, rule: ListFieldRule, action: string): void {
    this.lifecycle.registerTrackedList(field, rule, action);
  }

  /** The type of the asset lets members write their own content of it (`AUTHORED`). */
  isAuthored(assetType: AssetRow["assetType"]): boolean {
    return this.types.isAuthored(assetType);
  }

  /** The only account that reads the asset's history (`ContentPrivacy.historyOwner`); null otherwise. */
  historyOwnerOf(asset: AssetRow, db: AppDatabase): Promise<string | null> {
    return this.types.historyOwnerOf(asset, db);
  }

  /** The only account that may know the asset (a private note's author); null otherwise. */
  privateOwnerOf(asset: AssetRow, db: AppDatabase): Promise<string | null> {
    return this.types.privateOwnerOf(asset, db);
  }

  /** The search group of each asset of the hits, for the types that have groups (`searchFacets`). */
  searchFacetsOf(
    hits: readonly { id: string; assetType: AssetRow["assetType"] }[],
    db: AppDatabase,
  ): Promise<Map<string, string>> {
    return this.types.searchFacetsOf(hits, db);
  }

  /** The condition for one search group of a type; null when the type has no groups. */
  searchFacetWhere(assetType: AssetRow["assetType"], facet: string): SQL | null {
    return this.types.searchFacetWhere(assetType, facet);
  }

  // ---------------------------------------------------------------------------
  // Reference index (see ReferenceIndex)
  // ---------------------------------------------------------------------------

  /** Builds `asset_references` again in batches (repair, `content:reindex --force`); returns how many assets were read. */
  rebuildReferences(options: { batchSize?: number } = {}): Promise<number> {
    return this.references.rebuild(options);
  }

  /** Rebuilds the reference index once when its rules changed (`CONTENT_REFERENCE_INDEX_VERSION`). */
  ensureReferenceIndex(): Promise<boolean> {
    return this.references.ensureUpToDate();
  }

  // ---------------------------------------------------------------------------
  // Port for domain modules: writes of the asset row (see AssetLifecycle)
  // ---------------------------------------------------------------------------

  /**
   * Changes a list from `registerTrackedList`. `build` gets the list with the asset locked.
   * Archived assets refuse it like every other change.
   */
  updateTrackedList(
    scope: ActionScope,
    params: {
      assetId: string;
      field: string;
      build(current: readonly string[]): readonly string[];
      baseVersion?: number;
    },
  ): Promise<ChangeResult<AssetRow>> {
    return this.lifecycle.updateTrackedList(scope, params);
  }

  /** Sets the licence of content of the campaign. */
  updateLicense(
    scope: ActionScope,
    params: { campaignId: string; assetId: string; license: ContentLicense | null; baseVersion?: number },
  ): Promise<ChangeResult<AssetRow>> {
    return this.lifecycle.updateLicense(scope, params);
  }

  /** Sets the language of content of the campaign. */
  updateLanguage(
    scope: ActionScope,
    params: { campaignId: string; assetId: string; language: ContentLanguage | null; baseVersion?: number },
  ): Promise<ChangeResult<AssetRow>> {
    return this.lifecycle.updateLanguage(scope, params);
  }

  /** The languages content the viewer may read is in or translated into. */
  listLanguages(access: ContentAccess): Promise<ContentLanguage[]> {
    return this.repository.listLanguages(this.db, access.searchWhere());
  }

  /** Gives a copy made in the campaign the licence, the language and the translations of its source. */
  copyLicenseAndTranslations(scope: ActionScope, params: { campaignId: string; fromAssetId: string; toAssetId: string }): Promise<void> {
    return this.lifecycle.copyLicenseAndTranslations(scope, params);
  }

  createBase(
    scope: ActionScope,
    params: { actorId: string; campaignId: string | null },
    input: CreateAssetBaseDto,
  ): Promise<AssetRecord> {
    return this.lifecycle.createBase(scope, params, input);
  }

  /**
   * Fields the client sent unchanged while somebody else changed them keep the newer value; they
   * are listed in `merged`.
   */
  updateMetadata(
    scope: ActionScope,
    params: AssetCommandInput & {
      actorId: string;
      patch: Omit<UpdateAssetMetadataDto, "expectedVersion">;
    },
  ): Promise<AssetRecord & Pick<ChangeResult<AssetRow>, "merged">> {
    return this.lifecycle.updateMetadata(scope, params);
  }

  archiveBase(scope: ActionScope, params: AssetCommandInput): Promise<AssetRecord> {
    return this.lifecycle.archiveBase(scope, params);
  }

  /**
   * Brings back the status from before archiving, so a draft stays a draft. Assets archived before
   * the history have no earlier status on record and become active.
   */
  restoreBase(scope: ActionScope, params: AssetCommandInput): Promise<AssetRecord> {
    return this.lifecycle.restoreBase(scope, params);
  }

  /**
   * Deletes the asset for good (history unreadable afterwards, no undo), only while nothing uses,
   * links or refers to it (the delete guards, 409 with `details.blockingUsages`). The module deletes
   * its own row of the asset in the same action.
   */
  deleteBase(scope: ActionScope, params: AssetCommandInput): Promise<void> {
    return this.lifecycle.deleteBase(scope, params);
  }

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  /**
   * Loads an asset regardless of status, so archived definitions stay resolvable for existing usages.
   */
  async get(assetId: string, db: AppDatabase = this.db): Promise<AssetRecord | null> {
    const asset = await this.repository.findById(db, assetId);

    return asset ? this.toRecord(db, asset) : null;
  }

  /** Loads assets regardless of status; ids without an asset are missing from the result. */
  async findMany(
    assetIds: readonly string[],
    db: AppDatabase = this.db,
  ): Promise<Map<string, AssetRow>> {
    const rows = await this.repository.findByIds(db, [...new Set(assetIds)]);

    return new Map(rows.map((asset) => [asset.id, asset]));
  }

  /**
   * The campaign's assets (any status but deleted) of the given types named like one of the names,
   * regardless of case, oldest first: how an import finds content that is already there.
   */
  listByNames(
    db: AppDatabase,
    campaignId: string,
    assetTypes: readonly string[],
    names: readonly string[],
  ): Promise<AssetRow[]> {
    return this.repository.listByTitles(db, campaignId, assetTypes, names);
  }

  /**
   * Global content the campaign may use for content another campaign named (by type, then family
   * code, else slug): the one fitting the campaign's ruleset, so 2014 content finds its 2024 copy.
   * Answers by the named id; what has no counterpart is missing.
   */
  async findSystemCounterparts(
    db: AppDatabase,
    campaignId: string,
    named: readonly { assetId: string; assetType: string; slug: string; family: string | null }[],
  ): Promise<Map<string, string>> {
    const result = new Map<string, string>();
    const rulesetId = named.length > 0 ? await this.campaignAccess.findRulesetId(campaignId, db) : null;

    if (!rulesetId) return result;
    const candidates = await this.repository.listSystemFitting(db, rulesetId, [...new Set(named.map((entry) => entry.assetType))], {
      families: [...new Set(named.flatMap((entry) => (entry.family ? [entry.family] : [])))],
      slugs: [...new Set(named.map((entry) => entry.slug))],
    });

    for (const entry of named) {
      const sameType = candidates.filter((candidate) => candidate.assetType === entry.assetType);
      const found =
        sameType.find((candidate) => candidate.id === entry.assetId) ??
        (entry.family ? sameType.find((candidate) => candidate.family === entry.family) : undefined) ??
        sameType.find((candidate) => candidate.slug === entry.slug);

      if (found) result.set(entry.assetId, found.id);
    }

    return result;
  }

  /**
   * The official package of a ruleset, which a new campaign takes over as its own copy: the active
   * rule content and monsters of the ruleset's workbench, without one every active global rule
   * content fitting the ruleset (kept from before the workbenches).
   */
  listOfficialContent(db: AppDatabase, rulesetId: string, workbenchId: string | null): Promise<string[]> {
    return workbenchId
      ? this.repository.listActiveCampaignIds(db, workbenchId, [...this.types.ruleTypes(), "MONSTER"])
      : this.repository.listActiveSystemIds(db, rulesetId, this.types.ruleTypes());
  }

  /** The campaign's active content of these types, by id. */
  listActiveIds(db: AppDatabase, campaignId: string, assetTypes: readonly string[]): Promise<string[]> {
    return this.repository.listActiveCampaignIds(db, campaignId, assetTypes);
  }

  /**
   * Keeps assets from being archived until the transaction ends, for callers that make them depend
   * on each other. Does not block other callers of this method.
   */
  async lockForUse(assetIds: readonly string[], db: AppDatabase): Promise<void> {
    await this.repository.lockShared(db, [...new Set(assetIds)]);
  }

  /**
   * Asserts that an asset may be newly selected in a campaign: the campaign's own and not archived
   * (global content reaches a campaign only as a copy).
   */
  async assertAvailable(input: { assetId: string; campaignId: string }, db: AppDatabase = this.db): Promise<AssetRecord> {
    const asset = await this.requireAsset(db, input.assetId);

    if (asset.campaignId !== input.campaignId) {
      throw new NotFoundError("Asset not found");
    }
    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Archived assets cannot be selected", { assetId: asset.id });
    }

    return this.toRecord(db, asset);
  }

  /**
   * Checks the assets a stored definition refers to, for rule content modules. `missing` holds
   * unknown assets, assets of other campaigns and unpublished global ones (404 for the caller);
   * `issues` wrong types, self references, archived and incompatible assets (409). A global owner
   * may only refer to active global assets that cover all of its rulesets; a campaign owner only to
   * its own assets.
   */
  async collectReferenceIssues(
    db: AppDatabase,
    owner: { assetId: string; campaignId: string | null },
    references: readonly AssetReference[],
  ): Promise<{ missing: AssetReferenceIssue[]; issues: AssetReferenceIssue[] }> {
    const missing: AssetReferenceIssue[] = [];
    const issues: AssetReferenceIssue[] = [];

    if (references.length === 0) {
      return { missing, issues };
    }

    const referenced = await this.findMany(
      references.map((reference) => reference.assetId),
      db,
    );
    // Global and library content may only refer to content valid wherever it is valid.
    const checksRulesets = await this.namesOwnRulesets(db, owner.campaignId);
    const ownRulesets = checksRulesets ? await this.ownRulesets(db, owner.assetId) : null;

    for (const reference of references) {
      const target = referenced.get(reference.assetId);
      const report = (message: string) => issues.push({ path: reference.path, message });

      if (!target || target.campaignId !== owner.campaignId) {
        missing.push({ path: reference.path, message: "Asset not found" });
        continue;
      }

      if (!reference.assetTypes.includes(target.assetType)) {
        report(`Expected an asset of type ${reference.assetTypes.join(" or ")}`);
        continue;
      }

      if (target.id === owner.assetId) {
        report("An asset cannot refer to itself");
        continue;
      }

      if (target.status === "ARCHIVED") {
        report("The asset is archived");
        continue;
      }

      if (owner.campaignId === null && (target.scope !== "SYSTEM" || target.status !== "ACTIVE")) {
        report("Global content can only refer to active global assets");
      } else if (checksRulesets && !(await this.coversRulesets(db, target, ownRulesets))) {
        report("The asset is not available for all rulesets of the referring content");
      }
    }

    return { missing, issues };
  }

  /** Rulesets of each asset; a neutral asset has none. For modules that show or compare them. */
  listRulesetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string[]>> {
    return this.repository.listRulesetIds(db, assetIds);
  }

  /** The assets whose stored references point at the target, with the reference. */
  listReferencing(
    db: AppDatabase,
    targetAssetId: string,
    filter: { campaignId?: string | undefined } = {},
  ): Promise<{ source: AssetRow; reference: StoredAssetReference }[]> {
    return this.repository.listReferencing(db, targetAssetId, filter);
  }

  /**
   * Whether content of this owner names its own rulesets: global content and the content of a
   * library; a campaign's content always uses the campaign's ruleset.
   */
  async namesOwnRulesets(db: AppDatabase, campaignId: string | null): Promise<boolean> {
    return campaignId === null || (await this.campaignAccess.findKind(campaignId, db)) === "LIBRARY";
  }

  /**
   * The rulesets content is used with: the campaign's for a campaign's content, its own for global
   * and library content (null: neutral, every ruleset).
   */
  async rulesetsOfContent(db: AppDatabase, owner: { campaignId: string | null; assetId: string }): Promise<string[] | null> {
    if (!(await this.namesOwnRulesets(db, owner.campaignId))) {
      const rulesetId = await this.campaignAccess.findRulesetId(owner.campaignId as string, db);
      return rulesetId ? [rulesetId] : [];
    }

    return this.ownRulesets(db, owner.assetId);
  }

  /** `rulesetsOfContent` for many owners at once, by asset id. */
  async rulesetsOfContents(
    db: AppDatabase,
    owners: readonly { campaignId: string | null; assetId: string }[],
  ): Promise<Map<string, string[] | null>> {
    const campaignIds = [...new Set(owners.flatMap((owner) => (owner.campaignId === null ? [] : [owner.campaignId])))];
    const kinds = new Map(
      await Promise.all(campaignIds.map(async (id) => [id, await this.campaignAccess.findKind(id, db)] as const)),
    );
    const campaignRulesets = await this.campaignAccess.findRulesetIds(
      campaignIds.filter((id) => kinds.get(id) !== "LIBRARY"),
      db,
    );
    const own = owners.filter((owner) => owner.campaignId === null || kinds.get(owner.campaignId) === "LIBRARY");
    const ownAssets = await this.findMany(own.map((owner) => owner.assetId), db);
    const ownRulesets = await this.listRulesetIds(db, own.map((owner) => owner.assetId));
    const result = new Map<string, string[] | null>();

    for (const owner of owners) {
      if (owner.campaignId !== null && kinds.get(owner.campaignId) !== "LIBRARY") {
        const rulesetId = campaignRulesets.get(owner.campaignId);
        result.set(owner.assetId, rulesetId ? [rulesetId] : []);
      } else {
        result.set(
          owner.assetId,
          ownAssets.get(owner.assetId)?.rulesetPolicy === "NEUTRAL" ? null : (ownRulesets.get(owner.assetId) ?? []),
        );
      }
    }

    return result;
  }

  /** Rulesets of an asset; null for a neutral one, which fits every ruleset. */
  async ownRulesets(db: AppDatabase, assetId: string): Promise<string[] | null> {
    const asset = await this.requireAsset(db, assetId);

    if (asset.rulesetPolicy === "NEUTRAL") {
      return null;
    }

    return (await this.repository.listRulesetIds(db, [assetId])).get(assetId) ?? [];
  }

  /** A neutral target fits everything; a restricted one must cover every given ruleset. */
  private async coversRulesets(
    db: AppDatabase,
    target: AssetRow,
    rulesets: readonly string[] | null,
  ): Promise<boolean> {
    if (target.rulesetPolicy === "NEUTRAL") {
      return true;
    }

    if (rulesets === null) {
      return false;
    }

    const targetRulesets = new Set(
      (await this.repository.listRulesetIds(db, [target.id])).get(target.id) ?? [],
    );

    return rulesets.every((rulesetId) => targetRulesets.has(rulesetId));
  }

  /**
   * Rejects campaign assets that belong to another campaign (reported as 404 to avoid leaking ids).
   */
  assertSameCampaign(asset: AssetRow, campaignId: string): void {
    if (asset.scope === "CAMPAIGN" && asset.campaignId !== campaignId) {
      throw new NotFoundError("Asset not found");
    }
  }

  async resolveVariant(
    input: { assetFamilyId: string; rulesetId: string; campaignId?: string | null },
    db: AppDatabase = this.db,
  ): Promise<AssetRecord | null> {
    const [variant] = await this.repository.listFamilyVariants(db, {
      assetFamilyId: input.assetFamilyId,
      rulesetId: input.rulesetId,
      campaignId: input.campaignId ?? null,
    });

    return variant ? this.toRecord(db, variant) : null;
  }

  // ---------------------------------------------------------------------------
  // Access helpers for HTTP use cases
  // ---------------------------------------------------------------------------

  assertAuthenticated(context: RequestContext): string {
    if (!context.actorId) {
      throw new UnauthenticatedError("Authentication required");
    }

    return context.actorId;
  }

  /**
   * Throws unless the actor may do this with content of the campaign, or with global content when
   * `campaignId` is null; the rule is `decideContentWrite`. Unknown campaigns and non-members get
   * 404 with `notFoundMessage`, so nothing is leaked; members without the right get 403. Runs in
   * the transaction of the action when given its handle. Returns the actor id.
   */
  async assertCanWrite(
    context: RequestContext,
    action: ContentWriteAction,
    campaignId: string | null,
    db: AppDatabase,
    notFoundMessage = "Campaign not found",
  ): Promise<string> {
    const actorId = this.assertAuthenticated(context);
    const isAdmin = isSysAdminRole(context.systemRole);
    let campaignRole: CampaignRole | null = null;

    if (campaignId !== null) {
      const campaign = await this.campaignAccess.findCampaignRole(campaignId, actorId, db);

      if (!campaign) {
        throw new NotFoundError(notFoundMessage);
      }

      campaignRole = campaignRoleOf(campaign);
    }

    const decision = decideContentWrite({ isAdmin, campaignRole }, action, { campaignId });

    if (decision === "NOT_FOUND") {
      throw new NotFoundError(notFoundMessage);
    }

    if (decision === "FORBIDDEN") {
      throw new ForbiddenError("Insufficient permissions");
    }

    return actorId;
  }

  /**
   * The write rule of authored content (`AUTHORED`, notes): every member may create it; its author
   * may change and archive it, game master and editors too (`decideContentWrite`), but content
   * private to somebody else is unknown to everybody else (404). Returns the actor id.
   */
  async assertCanWriteAuthored(
    context: RequestContext,
    action: "EDIT" | "CHANGE_LIFECYCLE",
    target: { campaignId: string; asset?: AssetRow },
    db: AppDatabase,
    notFoundMessage = "Campaign not found",
  ): Promise<string> {
    const actorId = this.assertAuthenticated(context);
    const isAdmin = isSysAdminRole(context.systemRole);
    const campaign = await this.campaignAccess.findCampaignRole(target.campaignId, actorId, db);

    if (!campaign) {
      throw new NotFoundError("Campaign not found");
    }

    const campaignRole = campaignRoleOf(campaign);

    if (!target.asset) {
      if (campaignRole === null && !isAdmin) throw new NotFoundError("Campaign not found");
      return actorId;
    }

    const owner = await this.privateOwnerOf(target.asset, db);

    if (owner !== null && owner !== actorId) {
      throw new NotFoundError(notFoundMessage);
    }

    if ((await this.types.authorOf(target.asset, db)) === actorId && (campaignRole !== null || isAdmin)) {
      return actorId;
    }

    const decision = decideContentWrite({ isAdmin, campaignRole }, action, { campaignId: target.campaignId });

    if (decision === "NOT_FOUND") throw new NotFoundError(notFoundMessage);

    if (decision === "FORBIDDEN") {
      // A player learns nothing about content they can't read (a note for the game master's eyes).
      if (!(await this.isReadableBy(context, target.asset, db))) throw new NotFoundError(notFoundMessage);

      throw new ForbiddenError("Insufficient permissions");
    }

    return actorId;
  }

  /**
   * Which of the assets that content refers to the viewer may see, to strip hidden references from
   * player views. In a campaign the access session decides (`READ`); outside of one (`access`
   * null) only active global assets count.
   */
  async referenceVisibility(
    access: ContentAccess | null,
    assetIds: readonly string[],
    db: AppDatabase = this.db,
  ): Promise<(assetId: string) => boolean> {
    const referenced = [...(await this.findMany(assetIds, db)).values()];
    const visible = access
      ? await access.readableIds("READ", referenced)
      : new Set(
          referenced
            .filter((asset) => asset.scope === "SYSTEM" && asset.status === "ACTIVE")
            .map((asset) => asset.id),
        );

    return (assetId) => visible.has(assetId);
  }

  /** Loads an asset requested in a campaign; what the viewer may not read is reported as 404. */
  async requireReadable(
    access: ContentAccess,
    assetId: string,
    purpose: ContentReadPurpose = "READ",
  ): Promise<AssetRow> {
    return access.require(purpose, await this.repository.findById(this.db, assetId));
  }

  /**
   * What a window around readable content shows of it besides its body: what its licence and language
   * say, its search group, and the id its own module knows it by (null where the type names no table).
   */
  async frameOf(
    context: RequestContext,
    campaignId: string,
    asset: AssetRow,
  ): Promise<{ contentId: string | null; facet: string | null; license: ResponseAssetLicenseDto }> {
    const { texts } = this.types.get(asset.assetType) ?? {};
    const facets = await this.searchFacetsOf([asset], this.db);

    return {
      contentId: texts ? await this.translations.contentIdOf(this.db, asset.id, texts.table) : null,
      facet: facets.get(asset.id) ?? null,
      license: toAssetLicenseResponse(
        asset,
        await this.translations.languagesOf(this.db, asset.id),
        await this.canWriteAsset(context, { campaignId, assetId: asset.id }),
      ),
    };
  }

  /** Assets are changed directly through system administration only. */
  assertCanManage(context: RequestContext): void {
    this.assertAuthenticated(context);

    if (!isSysAdminRole(context.systemRole)) {
      throw new ForbiddenError("Insufficient permissions");
    }
  }

  /** Archiving and restoring an asset directly; see `assertCanWrite`. */
  /**
   * The generic asset routes (`/assets/:assetId`) carry no `:campaignId`, so the central read-only
   * check can't see their campaign: their use cases ask here, before the transaction (the check uses
   * its own connection). `mayWrite` is the route's own rights check, run first, so a read-only
   * campaign is only named to those who may write its content anyway.
   */
  async assertCampaignWritableForAsset(assetId: string, mayWrite: (db: AppDatabase) => Promise<void>): Promise<void> {
    await mayWrite(this.db);
    const asset = await this.repository.findById(this.db, assetId);
    const port = this.campaignWrites();

    if (asset?.campaignId && port) {
      await assertCampaignWritable(port, asset.campaignId);
    }
  }

  /**
   * The write rule for changing an asset through the generic routes of other modules (links): an
   * asset members write themselves follows `assertCanWriteAuthored` (its author, or game master and
   * editors), everything else `assertCanWrite` of the campaign; private content of somebody else is
   * missing (404).
   */
  async assertCanWriteAsset(
    context: RequestContext,
    action: "EDIT" | "CHANGE_LIFECYCLE",
    target: { campaignId: string; assetId: string },
    db: AppDatabase,
  ): Promise<void> {
    const asset = await this.repository.findById(db, target.assetId);

    if (asset && asset.campaignId === target.campaignId && this.isAuthored(asset.assetType)) {
      await this.assertCanWriteAuthored(context, action, { campaignId: target.campaignId, asset }, db, "Asset not found");
      return;
    }

    await this.assertCanWrite(context, action, target.campaignId, db);
    await this.assertNotPrivateToOther(context.actorId, asset ?? target.assetId, db);
  }

  /** Whether the actor may edit the asset (`assertCanWriteAsset`), for answers that offer it. */
  async canWriteAsset(context: RequestContext, target: { campaignId: string; assetId: string }): Promise<boolean> {
    try {
      await this.assertCanWriteAsset(context, "EDIT", target, this.db);
      return true;
    } catch (error) {
      if (error instanceof ForbiddenError || error instanceof NotFoundError) return false;
      throw error;
    }
  }

  /** Throws `NotFoundError` unless the actor reads the asset (`READ`), so a link can't reveal it. */
  async assertReadableBy(
    context: RequestContext,
    assetId: string,
    db: AppDatabase,
    notFoundMessage = "Asset not found",
  ): Promise<void> {
    const asset = await this.repository.findById(db, assetId);

    if (asset && !(await this.isReadableBy(context, asset, db))) {
      throw new NotFoundError(notFoundMessage);
    }
  }

  /** Whether the actor reads the asset (`READ`) in its campaign; global assets count as readable. */
  private async isReadableBy(context: RequestContext, asset: AssetRow, db: AppDatabase): Promise<boolean> {
    return (await this.readableAmong(context, [asset], db)).has(asset.id);
  }

  /**
   * The assets among `items` the actor reads (`READ`), each in its own campaign; global assets count
   * as readable, an actor without account (jobs) reads no campaign content. For answers that name
   * content found by other rules than the actor's rights, such as what still uses an asset.
   */
  async readableAmong(context: RequestContext, items: readonly AssetRow[], db: AppDatabase): Promise<Set<string>> {
    const readable = new Set(items.filter((asset) => asset.campaignId === null).map((asset) => asset.id));
    const { actorId } = context;

    if (!actorId) return readable;

    const byCampaign = new Map<string, AssetRow[]>();

    for (const asset of items) {
      if (asset.campaignId !== null) {
        byCampaign.set(asset.campaignId, [...(byCampaign.get(asset.campaignId) ?? []), asset]);
      }
    }

    const isAdmin = isSysAdminRole(context.systemRole);

    for (const [campaignId, assetsOfCampaign] of byCampaign) {
      const campaign = await this.campaignOf(context, campaignId, actorId, db);
      const campaignRole = campaign?.campaignRole ?? null;

      if (!campaign || (!campaignRole && !isAdmin)) continue;

      const access = await this.accessFor(
        {
          actorId,
          isAdmin,
          campaignId: campaign.campaignId,
          rulesetId: campaign.rulesetId,
          campaignRole,
          view: contentViewOf({ isAdmin, campaignRole }),
        },
        db,
      );

      for (const id of await access.readableIds("READ", assetsOfCampaign)) readable.add(id);
    }

    return readable;
  }

  /**
   * Content private to somebody else (a private note) doesn't exist for anybody else, also on the
   * generic routes of assets (tags, links, media, lifecycle), administrators included: 404.
   */
  async assertNotPrivateToOther(
    actorId: string | null,
    asset: AssetRow | string,
    db: AppDatabase,
    notFoundMessage = "Asset not found",
  ): Promise<void> {
    const row = typeof asset === "string" ? await this.repository.findById(db, asset) : asset;

    if (!row) return;

    const owner = await this.privateOwnerOf(row, db);

    if (owner !== null && owner !== actorId) {
      throw new NotFoundError(notFoundMessage);
    }
  }

  /**
   * Resolves who looks at a campaign: role, administrator and with that the view (full for owner,
   * editors and administrators, player otherwise). Non-members get 404 so campaign existence is
   * not leaked.
   */
  async resolveCampaignViewer(context: RequestContext, campaignId: string): Promise<ContentViewer> {
    const actorId = this.assertAuthenticated(context);
    const campaign = await this.campaignOf(context, campaignId, actorId, this.db);
    const isAdmin = isSysAdminRole(context.systemRole);
    const campaignRole = campaign?.campaignRole ?? null;

    if (!campaign || (!campaignRole && !isAdmin)) {
      throw new NotFoundError("Campaign not found");
    }

    return {
      actorId,
      isAdmin,
      campaignId: campaign.campaignId,
      rulesetId: campaign.rulesetId,
      campaignRole,
      view: contentViewOf({ isAdmin, campaignRole }),
      ...(context.viewAs ? { observerId: context.viewAs.actorId } : {}),
    };
  }

  /**
   * The campaign and the actor's role in it: from the request when its campaign hook already found
   * it (`RequestContext.campaign`), else looked up. Null when the campaign doesn't exist.
   */
  private async campaignOf(
    context: RequestContext,
    campaignId: string,
    actorId: string,
    db: AppDatabase,
  ): Promise<RequestCampaign | null> {
    if (context.campaign?.campaignId === campaignId) return context.campaign;

    const found = await this.campaignAccess.findCampaignRole(campaignId, actorId, db);

    return found && { campaignId: found.campaignId, rulesetId: found.rulesetId, campaignRole: campaignRoleOf(found) };
  }

  /**
   * The read access of the actor in the campaign for this request; see `ContentAccess`. Non-members
   * get 404. Load it once per request and pass it on instead of loading grants again.
   */
  async access(context: RequestContext, campaignId: string): Promise<ContentAccess> {
    return this.accessFor(await this.resolveCampaignViewer(context, campaignId));
  }

  /**
   * `access` for a viewer that is already resolved. Inside a transaction, pass its handle: the
   * grants are then read in it, and a failing provider fails the transaction.
   *
   * Archived content stays readable while the campaign uses it: while content of a type that
   * `usesContent` (characters, NPCs) and is not archived refers to it. The viewer must be able to
   * read that content too, so a player sees the archived class of a character they see, but not
   * what an NPC only the game master knows uses.
   */
  async accessFor(viewer: ContentViewer, db: AppDatabase = this.db): Promise<ContentAccess> {
    // The session keeps the handle, so its later reads stay in the caller's transaction.
    const deps = { db, repository: this.repository };
    // One query for what providers grant and what is private to others, one for what is in use
    // (none while no type uses content); one after the other, so a request holds one connection.
    const { visibleIds, hiddenIds, ownIds, unlistedIds } = await this.repository.listVisibility(db, {
      visible: viewer.view === "PLAYER" ? this.types.visibilityParts(viewer) : [],
      unlisted: viewer.view === "PLAYER" ? this.types.visibilityParts(viewer, false) : [],
      hidden: [
        ...this.types.hiddenParts(viewer),
        ...(viewer.observerId ? this.types.hiddenParts({ campaignId: viewer.campaignId, actorId: viewer.observerId }) : []),
      ],
      own: viewer.view === "PLAYER" ? this.types.authoredByParts(viewer) : [],
    });
    const uses = await this.repository.listUses(db, viewer.campaignId, [...this.types.usingTypes()]);
    const authored = {
      hiddenAssetIds: new Set(hiddenIds),
      types: this.types.authoredTypes(),
      ownAssetIds: new Set(ownIds),
      authoredByTypes: this.types.authoredByTypes(),
      unlistedAssetIds: new Set(unlistedIds),
    };
    const visibleAssetIds = new Set(visibleIds);
    let readableUsers: ReadonlySet<string>;

    if (viewer.view === "FULL") {
      readableUsers = new Set(uses.map(({ sourceAssetId }) => sourceAssetId));
    } else {
      // Only players need the users themselves, to see which of them they may read.
      const users = await this.repository.findByIds(db, [
        ...new Set(uses.map(({ sourceAssetId }) => sourceAssetId)),
      ]);

      readableUsers = await new ContentAccess(viewer, visibleAssetIds, new Set(), deps, authored).readableIds(
        "READ",
        users,
      );
    }

    const inUseAssetIds = new Set(
      uses
        .filter(({ sourceAssetId }) => readableUsers.has(sourceAssetId))
        .map(({ targetAssetId }) => targetAssetId),
    );

    return new ContentAccess(viewer, visibleAssetIds, inUseAssetIds, deps, authored);
  }

  /**
   * Assets of the campaign private to somebody else than the actor, for counts that must not
   * include them (tag usages).
   */
  async listHiddenAssetIdsFor(actorId: string | null, campaignId: string, db: AppDatabase = this.db): Promise<string[]> {
    return actorId ? this.listHiddenAssetIds({ actorId, campaignId }, db) : [];
  }

  private async listHiddenAssetIds(
    viewer: Pick<ContentViewer, "actorId" | "campaignId">,
    db: AppDatabase,
  ): Promise<string[]> {
    return (await this.repository.listVisibility(db, { visible: [], hidden: this.types.hiddenParts(viewer) })).hiddenIds;
  }

  /**
   * For visibility providers: the campaign's assets (of the given types) among ids read from
   * stored JSON, as a select of `id`. Ids that are no uuid match nothing.
   */
  campaignAssetsAmong(
    ids: SQL,
    filter: { campaignId: string; types?: readonly AssetRow["assetType"][] | undefined },
  ): SQL {
    return this.repository.campaignAssetsAmongQuery(ids, filter);
  }

  /**
   * For visibility providers: the campaign's assets (of the given types) that the sources (a select
   * of `id`) refer to, read from the reference index, so nothing stored is parsed on reading.
   */
  campaignAssetsReferencedBy(
    sources: SQL,
    filter: { campaignId: string; types?: readonly AssetRow["assetType"][] | undefined },
  ): SQL {
    return this.repository.referencedAssetIdsQuery(sources, filter);
  }

    /** What the visibility providers grant the viewer, without what the access session adds. */
  async listVisibleAssetIds(
    viewer: Pick<ContentViewer, "campaignId" | "actorId">,
    db: AppDatabase = this.db,
  ): Promise<string[]> {
    return (await this.repository.listVisibility(db, { visible: this.types.visibilityParts(viewer), hidden: [] }))
      .visibleIds;
  }

  async requireAsset(db: AppDatabase, assetId: string): Promise<AssetRow> {
    const asset = await this.repository.findById(db, assetId);

    if (!asset) {
      throw new NotFoundError("Asset not found");
    }

    return asset;
  }

  async toRecord(db: AppDatabase, asset: AssetRow): Promise<AssetRecord> {
    return this.lifecycle.toRecord(db, asset);
  }
}
