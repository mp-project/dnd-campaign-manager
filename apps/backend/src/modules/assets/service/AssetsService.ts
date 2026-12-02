import type { SQL } from "drizzle-orm";
import type { ZodType } from "zod";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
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
  ValidationError,
  VersionConflictError,
} from "#core/error/http/index";
import { findPgErrorCode } from "#core/db/findPgErrorCode";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import type {
  ActionScope,
  ActionVerifier,
  ChangeResult,
  ListFieldRule,
  TouchedEntity,
} from "#core/history/types";
import type { CampaignRole, RequestCampaign, RequestContext } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";
import {
  type CreateAssetBaseDto,
  CreateAssetBaseSchema,
} from "#src/modules/assets/domain/dto/CreateAssetDto";
import type { UpdateAssetMetadataDto } from "#src/modules/assets/domain/dto/UpdateAssetDto";
import type { AssetStatus } from "#src/modules/assets/domain/dto/BaseAssetDto";
import { slugify } from "#src/modules/assets/domain/slugify";
import type {
  AssetRecord,
  AssetRow,
  AssetsRepository,
  StoredAssetReference,
} from "#src/modules/assets/domain/repository/AssetsRepository";
import {
  ASSET_ENTITY_TYPE,
  assertReleasable,
  createTrackedAsset,
  CAMPAIGN_REVERTIBLE_ASSET_ACTIONS,
  type TrackedAsset,
} from "#src/modules/assets/history/TrackedAsset";
import { ContentAccess } from "#src/modules/assets/service/ContentAccess";

/**
 * Campaign facts the asset module needs; provided by the campaigns module.
 */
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
};

export type VisibilityInput = { campaignId: string; actorId: string };

/**
 * Lets other modules forbid archiving, for example while an asset is still in use. Runs at the end
 * of every action that archived the asset (undoing and restoring included), after the reference
 * index holds the action's final state, in its transaction; it may only use `db`. Throws to
 * reject the whole action.
 */
export type AssetArchiveGuard = {
  name: string;
  assertCanArchive(asset: AssetRow, db: AppDatabase): Promise<void>;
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

/**
 * What the module owning an asset type tells the content kernel about it. Only what cannot be
 * derived from elsewhere belongs here (tables, routes and rights already say the rest).
 */
/** Asset fields that change what content is valid: status and the rulesets it is for. */
const CONTENT_ASSET_FIELDS = new Set(["status", "rulesetIds", "rulesetPolicy"]);

/**
 * The asset whose content a touched row changed, if any: a created asset, a changed status or
 * rulesets, or a row that is part of the asset's content (not links, media, tags or a new name,
 * which leave the content as it is).
 */
function contentChangeOf(item: TouchedEntity): string[] {
  if (item.entityType === ASSET_ENTITY_TYPE) {
    return item.created || item.fields.some((field) => CONTENT_ASSET_FIELDS.has(field))
      ? [item.entityId]
      : [];
  }

  return item.contentOfRoot && item.root?.type === ASSET_ENTITY_TYPE ? [item.root.id] : [];
}

/**
 * Version of the rules behind `asset_references`. Raise it when a content type changes what it
 * reports as references; the deploy job (and locally the app at start) then rebuilds the index once.
 */
export const CONTENT_REFERENCE_INDEX_VERSION = 2;

/** Assets per transaction when the reference index is rebuilt. */
const REFERENCE_REBUILD_BATCH = 200;

/** Whether two lists of references are the same, order included (the first one names a usage). */
function sameReferences(
  a: readonly StoredAssetReference[],
  b: readonly StoredAssetReference[],
): boolean {
  return (
    a.length === b.length &&
    a.every((left, index) => {
      const right = b[index];

      return (
        right !== undefined &&
        left.targetAssetId === right.targetAssetId &&
        left.path === right.path &&
        left.kind === right.kind &&
        left.dependent === right.dependent &&
        left.forbids.length === right.forbids.length &&
        left.forbids.every((code, at) => right.forbids[at] === code)
      );
    })
  );
}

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
export type ContentPlayerView = {
  /** Player response of the module; use `z.object` to drop extra fields, `z.strictObject` to fail. */
  schema: ZodType;
  load(
    input: { campaignId: string; assetId: string; actorId: string },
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
export type ContentKind =
  | { kind: "RULE"; playerView?: ContentPlayerView }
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
export type ContentPrivacy = {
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
};

export type ContentTypeDefinition = ContentKind & {
  assetType: AssetRow["assetType"];
  editRoutes: ContentEditRoutes;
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
   * target. Without it the kernel runs `verify` for each source.
   */
  verifyDependents?(sources: readonly AssetRow[], db: AppDatabase): Promise<void>;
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

/** An asset a definition (class, species …) refers to, with where and which types are allowed. */
export type AssetReference = {
  assetId: string;
  path: (string | number)[];
  assetTypes: readonly AssetRow["assetType"][];
};

export type AssetReferenceIssue = { path: (string | number)[]; message: string };

type AssetCommandInput = {
  assetId: string;
  expectedVersion: number;
};

/**
 * Shared identity, lifecycle and catalog resolution for all linkable content.
 *
 * Port methods taking an action scope are meant to be called by domain use cases inside their own
 * action; they do not check domain permissions, which remain the caller's responsibility.
 */
export class AssetsService {
  private readonly visibilityProviders: AssetVisibilityProvider[] = [];
  private readonly archiveGuards: AssetArchiveGuard[] = [];
  private readonly deactivateHooks: AssetDeactivateHook[] = [];
  private readonly contentTypes = new Map<AssetRow["assetType"], ContentTypeDefinition>();
  private readonly campaignRevertibleActions = new Set<string>(CAMPAIGN_REVERTIBLE_ASSET_ACTIONS);
  private readonly releasableTypes = new Set<AssetRow["assetType"]>();
  /** The rebuild of the reference index running in this process, if any. */
  private referenceIndexRun: Promise<boolean> | undefined;
  public readonly trackedAsset: TrackedAsset;

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: AssetsRepository,
    private readonly campaignAccess: CampaignAccessPort,
  ) {
    this.trackedAsset = createTrackedAsset({
      repository,
      resolveRole: async (campaignId, actorId, tx) =>
        campaignRoleOf(await campaignAccess.findCampaignRole(campaignId, actorId, tx)),
      campaignRevertibleActions: this.campaignRevertibleActions,
      isReleasable: (assetType) => this.releasableTypes.has(assetType),
      isAuthored: (assetType) => this.isAuthored(assetType),
      historyOwner: (asset, db) => this.historyOwnerOf(asset, db),
      onDeactivate: async (asset, db) => {
        for (const hook of this.deactivateHooks) {
          await hook.onDeactivate(asset, db);
        }
      },
    });
  }

  /** Released active custom rule content is visible to every player of its campaign. */
  private enableRelease(assetType: AssetRow["assetType"]): void {
    if (this.releasableTypes.size === 0) {
      this.registerVisibilityProvider({
        name: "released",
        visibleIds: (input) => this.repository.releasedIdsQuery(input.campaignId),
      });
    }

    this.releasableTypes.add(assetType);
  }

  isReleasable(assetType: AssetRow["assetType"]): boolean {
    return this.releasableTypes.has(assetType);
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

  registerDeactivateHook(hook: AssetDeactivateHook): void {
    if (this.deactivateHooks.some((existing) => existing.name === hook.name)) {
      throw new Error(`Asset deactivate hook '${hook.name}' is already registered`);
    }

    this.deactivateHooks.push(hook);
  }

  /**
   * Builds `asset_references` again from the stored content of every registered type, e.g. to
   * repair it. Works in batches of `REFERENCE_REBUILD_BATCH` assets, each in its own transaction
   * with its assets locked, so an action that changes one meanwhile waits for its batch and can't
   * be overwritten with older references, and no single transaction holds the whole catalog.
   * Returns how many assets were read.
   */
  async rebuildReferences(options: { batchSize?: number } = {}): Promise<number> {
    const batchSize = options.batchSize ?? REFERENCE_REBUILD_BATCH;
    const assetTypes = [...this.contentTypes.values()]
      .filter((type) => type.references)
      .map((type) => type.assetType);
    let after: string | null = null;
    let count = 0;

    for (;;) {
      const ids = await this.repository.listIdsOfTypes(this.db, assetTypes, {
        after,
        limit: batchSize,
      });

      if (ids.length === 0) {
        return count;
      }

      await this.transactionManager.inTransaction(async (tx) =>
        this.storeReferences(await this.repository.findByIdsForUpdate(tx, ids), tx),
      );

      count += ids.length;
      after = ids[ids.length - 1] ?? null;

      if (ids.length < batchSize) {
        return count;
      }
    }
  }

  /**
   * Rebuilds the reference index when the stored index version is older than
   * `CONTENT_REFERENCE_INDEX_VERSION`, e.g. after the migration that added it or after the rules
   * of a type's references changed; the version is stored only after the last batch, so a run that
   * stops halfway starts again. Run by the deploy job (`dist/jobs/reindexContent.js`) before the
   * API starts and, in the background, by the API itself (local development). A second call while
   * one runs in this process joins it; runs in several processes only repeat each other's work.
   */
  ensureReferenceIndex(): Promise<boolean> {
    this.referenceIndexRun ??= this.bringReferenceIndexUpToDate().finally(() => {
      this.referenceIndexRun = undefined;
    });

    return this.referenceIndexRun;
  }

  private async bringReferenceIndexUpToDate(): Promise<boolean> {
    if ((await this.repository.findReferenceIndexVersion(this.db)) === CONTENT_REFERENCE_INDEX_VERSION) {
      return false;
    }

    await this.rebuildReferences();
    await this.repository.updateReferenceIndexVersion(this.db, CONTENT_REFERENCE_INDEX_VERSION);

    return true;
  }

  /**
   * Refuses a state of the asset that non-archived content referring to it forbids, e.g. a feature
   * that starts raising ability scores while a 2024 species grants it.
   */
  private async assertAllowedByReferrers(
    asset: AssetRow,
    referrers: readonly { source: AssetRow; reference: StoredAssetReference }[],
    db: AppDatabase,
  ): Promise<void> {
    if (referrers.length === 0) {
      return;
    }

    const properties = (await this.contentTypes.get(asset.assetType)?.properties?.(asset, db)) ?? [];

    if (properties.length === 0) {
      return;
    }

    const issues = referrers.flatMap(
      ({ source, reference }) =>
        source.status === "ARCHIVED"
          ? []
          : properties
              .filter((property) => reference.forbids.includes(property.code))
              .map((property) => ({
                assetId: source.id,
                assetType: source.assetType,
                name: source.title,
                path: reference.path,
                property: property.code,
                phrase: property.phrase,
              })),
    );

    if (issues.length > 0) {
      const phrases = [...new Set(issues.map((issue) => issue.phrase))].join(" or ");

      throw new ConflictError(`Referring content forbids that this asset ${phrases}`, {
        assetId: asset.id,
        usages: issues.map(({ assetId, assetType, name, path, property }) => ({
          assetId,
          assetType,
          name,
          path,
          property,
        })),
      });
    }
  }

  /**
   * Stores what the content of the assets refers to (types without `references` have nothing). Only
   * assets whose references differ from the stored ones are written, together in one delete and
   * one insert; most changes (text, numbers) leave the references as they were.
   */
  private async storeReferences(changed: readonly AssetRow[], db: AppDatabase): Promise<void> {
    const computed: { sourceAssetId: string; references: StoredAssetReference[] }[] = [];

    for (const asset of changed) {
      const references = await this.contentTypes.get(asset.assetType)?.references?.(asset, db);

      // No references for the type, or a stored definition that no longer parses: keep what the
      // index knew instead of losing it.
      if (references === undefined || references === null) {
        continue;
      }

      computed.push({
        sourceAssetId: asset.id,
        references: references.map((reference) => ({
          targetAssetId: reference.assetId,
          path: reference.path.join("."),
          kind: reference.kind,
          forbids: reference.forbids ?? [],
          dependent: reference.dependent ?? false,
        })),
      });
    }

    const stored = await this.repository.listReferencesOf(
      db,
      computed.map((entry) => entry.sourceAssetId),
    );
    const differing = computed.filter(
      (entry) => !sameReferences(stored.get(entry.sourceAssetId) ?? [], entry.references),
    );

    await this.repository.deleteReferences(
      db,
      differing.map((entry) => entry.sourceAssetId),
    );
    await this.repository.createReferences(db, differing);
  }

  /**
   * The one registration of a content type: what the module tells the kernel about it (see
   * `ContentTypeDefinition`). Release, shares, edit routes, undo rights, references and checks all
   * read it from here.
   */
  getContentType(assetType: AssetRow["assetType"]): ContentTypeDefinition | undefined {
    return this.contentTypes.get(assetType);
  }

  registerContentType(type: ContentTypeDefinition): void {
    if (this.contentTypes.has(type.assetType)) {
      throw new Error(`Content type '${type.assetType}' is already registered`);
    }

    if (type.kind === "RULE") {
      this.enableRelease(type.assetType);
    }

    if (type.kind === "AUTHORED") {
      const { privacy } = type;
      this.registerVisibilityProvider({
        name: `authored:${type.assetType}`,
        visibleIds: (input) => privacy.readableBy({ campaignId: input.campaignId, viewerId: input.actorId }),
      });
    }

    for (const action of type.revertibleActions ?? []) {
      this.campaignRevertibleActions.add(action);
    }

    this.contentTypes.set(type.assetType, type);
  }

  /**
   * Verifies the content an action touched, once at its end (see `ContentTypeDefinition.verify`).
   * Registered with the history as an action verifier by the assets module.
   */
  readonly contentVerifier: ActionVerifier = {
    name: "content",
    verify: async (touched, db) => {
      const assetIds = [...new Set(touched.flatMap(contentChangeOf))];
      // Sorted, so concurrent actions take the locks of the checks in the same order.
      const changed = (await this.repository.findByIds(db, assetIds)).sort((a, b) =>
        a.id.localeCompare(b.id),
      );
      const existing = new Set(changed.map((asset) => asset.id));

      // Deleted assets refer to nothing any more.
      await this.repository.deleteReferences(
        db,
        assetIds.filter((id) => !existing.has(id)),
      );

      // All references first, so every check below sees the state the action leaves behind,
      // also of the other assets it changed.
      await this.storeReferences(changed, db);

      // Who refers to the changed assets, for all of them at once (only types that report
      // properties a referrer may forbid).
      const referrers = await this.repository.listReferencingMany(
        db,
        changed
          .filter((asset) => asset.status !== "ARCHIVED" && this.contentTypes.get(asset.assetType)?.properties)
          .map((asset) => asset.id),
      );

      const archived = new Set(
        touched
          .filter(
            (item) => item.entityType === ASSET_ENTITY_TYPE && item.fields.includes("status"),
          )
          .map((item) => item.entityId),
      );

      for (const asset of changed) {
        if (asset.status !== "ARCHIVED") {
          await this.contentTypes.get(asset.assetType)?.verify?.(asset, db);
          await this.assertAllowedByReferrers(asset, referrers.get(asset.id) ?? [], db);
        } else if (archived.has(asset.id)) {
          // Archived by this action (an archived asset can't change otherwise): nothing that is
          // still active may need it, judged on the final state of everything the action changed.
          for (const guard of this.archiveGuards) {
            await guard.assertCanArchive(asset, db);
          }
        }
      }

      // Content that depends on what the action changed (a subclass on its class) must still fit
      // it. Archived targets need nothing: archiving is refused while active content refers to it.
      const dependents = await this.repository.listDependentSources(
        db,
        changed.filter((asset) => asset.status !== "ARCHIVED").map((asset) => asset.id),
      );

      const byType = new Map<AssetRow["assetType"], AssetRow[]>();

      for (const asset of dependents) {
        if (!existing.has(asset.id)) {
          byType.set(asset.assetType, [...(byType.get(asset.assetType) ?? []), asset]);
        }
      }

      for (const [assetType, sources] of byType) {
        const type = this.contentTypes.get(assetType);

        if (type?.verifyDependents) {
          await type.verifyDependents(sources, db);
        } else {
          for (const source of sources) {
            await type?.verify?.(source, db);
          }
        }
      }
    },
  };

  /**
   * Adds a list that another module stores for each asset, tracked as a field of the asset. GMs may
   * undo `action`, next to what they may undo anyway.
   */
  registerTrackedList(field: string, rule: ListFieldRule, action: string): void {
    const lists = this.trackedAsset.lists as Record<string, ListFieldRule>;

    if (lists[field]) {
      throw new Error(`Tracked asset list '${field}' is already registered`);
    }

    lists[field] = rule;
    this.campaignRevertibleActions.add(action);
  }

  // ---------------------------------------------------------------------------
  // Port for domain modules
  // ---------------------------------------------------------------------------

  /**
   * Changes a list from `registerTrackedList`. `build` gets the list with the asset locked.
   * Archived assets refuse it like every other change.
   */
  async updateTrackedList(
    scope: ActionScope,
    params: {
      assetId: string;
      field: string;
      build(current: readonly string[]): readonly string[];
      baseVersion?: number;
    },
  ): Promise<ChangeResult<AssetRow>> {
    return scope.change(this.trackedAsset, params.assetId, (current) => ({
      set: { [params.field]: params.build(current[params.field] as readonly string[]) },
      ...(params.baseVersion !== undefined ? { baseVersion: params.baseVersion } : {}),
    }));
  }

  async createBase(
    scope: ActionScope,
    params: { actorId: string; campaignId: string | null },
    input: CreateAssetBaseDto,
  ): Promise<AssetRecord> {
    const db = scope.tx;
    const data = CreateAssetBaseSchema.parse(input);
    const isSystem = params.campaignId === null;
    let rulesetIds: string[] = [];

    if (data.rulesetPolicy === "NEUTRAL" && data.rulesetIds?.length) {
      throw new ValidationError("Neutral assets cannot be restricted to rulesets");
    }

    if (isSystem) {
      rulesetIds = data.rulesetPolicy === "RESTRICTED" ? [...new Set(data.rulesetIds ?? [])] : [];
    } else {
      if (data.rulesetIds !== undefined) {
        throw new ValidationError("Campaign assets always use the campaign ruleset");
      }

      const campaign = await this.requireCampaign(db, params.campaignId as string, params.actorId);
      rulesetIds = data.rulesetPolicy === "RESTRICTED" ? [campaign.rulesetId] : [];
    }

    if (data.rulesetPolicy === "RESTRICTED" && rulesetIds.length === 0) {
      throw new ValidationError("Restricted assets require at least one ruleset");
    }

    if (data.assetFamilyId) {
      await this.assertFamilyMatches(db, data.assetFamilyId, data.assetType);
    }

    if (data.releasedToPlayers) {
      assertReleasable(
        { scope: isSystem ? "SYSTEM" : "CAMPAIGN", assetType: data.assetType },
        (assetType) => this.releasableTypes.has(assetType),
      );
    }

    const slug = data.slug ?? slugify(data.title);

    if (!slug) {
      throw new ValidationError("Asset slug cannot be derived from title");
    }

    const asset = await this.withConstraintErrors(() =>
      scope.create(this.trackedAsset, {
        assetType: data.assetType,
        title: data.title,
        slug,
        summary: data.summary ?? null,
        status: data.status,
        scope: isSystem ? "SYSTEM" : "CAMPAIGN",
        origin: isSystem ? "DEFAULT" : "CUSTOM",
        campaignId: params.campaignId,
        assetFamilyId: data.assetFamilyId ?? null,
        rulesetPolicy: data.rulesetPolicy,
        sourceReference: data.sourceReference ?? null,
        releasedToPlayers: data.releasedToPlayers,
        rulesetIds,
      }),
    );

    return { asset, rulesetIds };
  }

  /**
   * Fields the client sent unchanged while somebody else changed them keep the newer value; they
   * are listed in `merged`.
   */
  async updateMetadata(
    scope: ActionScope,
    params: AssetCommandInput & {
      actorId: string;
      patch: Omit<UpdateAssetMetadataDto, "expectedVersion">;
    },
  ): Promise<AssetRecord & Pick<ChangeResult<AssetRow>, "merged">> {
    const db = scope.tx;
    const { rulesetIds, ...fields } = params.patch;

    const { row, merged } = await this.withConstraintErrors(() =>
      scope.change(this.trackedAsset, params.assetId, async (current) => {
        if (current.status === "ARCHIVED") {
          throw new ConflictError("Archived assets cannot be modified");
        }

        if (fields.assetFamilyId) {
          await this.assertFamilyMatches(db, fields.assetFamilyId, current.assetType);
        }

        if (current.scope === "CAMPAIGN" && rulesetIds !== undefined) {
          throw new ValidationError("Campaign assets always use the campaign ruleset");
        }

        const nextPolicy = fields.rulesetPolicy ?? current.rulesetPolicy;

        if (nextPolicy === "NEUTRAL" && rulesetIds?.length) {
          throw new ValidationError("Neutral assets cannot be restricted to rulesets");
        }

        const nextRulesetIds = await this.resolveRulesetIdsForUpdate(db, {
          current,
          nextPolicy,
          rulesetIds,
          actorId: params.actorId,
        });
        const set: Record<string, unknown> = Object.fromEntries(
          Object.entries(fields).filter(([, value]) => value !== undefined),
        );

        if (nextRulesetIds) {
          set.rulesetIds = nextRulesetIds;
        }

        return { set, baseVersion: params.expectedVersion };
      }),
    );

    return { ...(await this.toRecord(db, row)), merged };
  }

  async archiveBase(scope: ActionScope, params: AssetCommandInput): Promise<AssetRecord> {
    const { row } = await scope.change(this.trackedAsset, params.assetId, (current) => {
      if (current.status === "ARCHIVED") {
        throw new ConflictError("Asset is already archived");
      }

      return { set: { status: "ARCHIVED" }, baseVersion: params.expectedVersion };
    });

    return this.toRecord(scope.tx, row);
  }

  /**
   * Brings back the status from before archiving, so a draft stays a draft. Assets archived before
   * the history have no earlier status on record and become active.
   */
  async restoreBase(scope: ActionScope, params: AssetCommandInput): Promise<AssetRecord> {
    const { row } = await scope.change(this.trackedAsset, params.assetId, async (current) => {
      if (current.status !== "ARCHIVED") {
        throw new ConflictError("Only archived assets can be restored");
      }

      // From a version before the archiving, the merge would keep the old status and answer as if
      // the asset had been restored.
      if (params.expectedVersion < current.version) {
        throw new VersionConflictError("The asset was changed by someone else", {
          currentVersion: current.version,
          conflicts: [],
        });
      }

      // Archived assets cannot change, so archiving is always the newest version.
      const before = await scope.valueAt(
        this.trackedAsset,
        params.assetId,
        "status",
        current.version - 1,
      );
      const status = before.known && before.value !== "ARCHIVED" ? before.value : "ACTIVE";

      return { set: { status }, baseVersion: params.expectedVersion };
    });

    return this.toRecord(scope.tx, row);
  }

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
   * Keeps assets from being archived until the transaction ends, for callers that make them depend
   * on each other. Does not block other callers of this method.
   */
  async lockForUse(assetIds: readonly string[], db: AppDatabase): Promise<void> {
    await this.repository.lockShared(db, [...new Set(assetIds)]);
  }

  /**
   * Asserts that an asset may be newly selected in a campaign: not archived, owned by the campaign
   * or global, and neutral or compatible with the campaign ruleset.
   */
  async assertAvailable(
    input: { assetId: string; campaignId: string; rulesetId: string },
    db: AppDatabase = this.db,
  ): Promise<AssetRecord> {
    const asset = await this.requireAsset(db, input.assetId);

    this.assertSameCampaign(asset, input.campaignId);

    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Archived assets cannot be selected", { assetId: asset.id });
    }

    if (asset.scope === "SYSTEM" && asset.status !== "ACTIVE") {
      throw new NotFoundError("Asset not found");
    }

    if (!(await this.repository.isCompatible(db, asset.id, input.rulesetId))) {
      throw new ConflictError("Asset is not available for the campaign ruleset", {
        assetId: asset.id,
        rulesetId: input.rulesetId,
      });
    }

    return this.toRecord(db, asset);
  }

  /**
   * Checks the assets a stored definition refers to, for rule content modules. `missing` holds
   * unknown assets, assets of other campaigns and unpublished global ones (404 for the caller);
   * `issues` wrong types, self references, archived and incompatible assets (409). A global owner
   * may only refer to active global assets that cover all of its rulesets; a campaign owner to its
   * own assets and active global ones, compatible with the campaign ruleset.
   */
  async collectReferenceIssues(
    db: AppDatabase,
    owner: { assetId: string; campaignId: string | null; campaignRulesetId: string | null },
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
    const ownRulesets = owner.campaignId === null ? await this.ownRulesets(db, owner.assetId) : null;

    for (const reference of references) {
      const target = referenced.get(reference.assetId);
      const report = (message: string) => issues.push({ path: reference.path, message });

      if (!target || (target.campaignId !== null && target.campaignId !== owner.campaignId)) {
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

      if (owner.campaignId === null) {
        if (target.scope !== "SYSTEM" || target.status !== "ACTIVE") {
          report("Global content can only refer to active global assets");
        } else if (!(await this.coversRulesets(db, target, ownRulesets))) {
          report("The asset is not available for all rulesets of the referring content");
        }

        continue;
      }

      if (target.scope === "SYSTEM" && target.status !== "ACTIVE") {
        missing.push({ path: reference.path, message: "Asset not found" });
        continue;
      }

      if (
        owner.campaignRulesetId &&
        !(await this.repository.isCompatible(db, target.id, owner.campaignRulesetId))
      ) {
        report("The asset is not available for the campaign ruleset");
      }
    }

    return { missing, issues };
  }

  /** Rulesets of each asset; a neutral asset has none. For modules that show or compare them. */
  listRulesetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string[]>> {
    return this.repository.listRulesetIds(db, assetIds);
  }

  /** Whether the asset may be used with the ruleset (neutral, or restricted to it). */
  isCompatible(db: AppDatabase, assetId: string, rulesetId: string): Promise<boolean> {
    return this.repository.isCompatible(db, assetId, rulesetId);
  }

  /** The assets whose stored references point at the target, with the reference. */
  listReferencing(
    db: AppDatabase,
    targetAssetId: string,
    filter: { campaignId?: string | undefined } = {},
  ): Promise<{ source: AssetRow; reference: StoredAssetReference }[]> {
    return this.repository.listReferencing(db, targetAssetId, filter);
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

    if (target.asset.createdBy === actorId && (campaignRole !== null || isAdmin)) {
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
      ? await access.readableIds("READ", referenced, db)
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

  /** Assets are changed directly through system administration only. */
  assertCanManage(context: RequestContext): void {
    this.assertAuthenticated(context);

    if (!isSysAdminRole(context.systemRole)) {
      throw new ForbiddenError("Insufficient permissions");
    }
  }

  /** Archiving and restoring an asset directly; see `assertCanWrite`. */
  async assertCanChangeLifecycle(
    context: RequestContext,
    assetId: string,
    db: AppDatabase,
  ): Promise<void> {
    const asset = await this.requireAsset(db, assetId);

    await this.assertNotPrivateToOther(context.actorId, asset, db);

    try {
      await this.assertCanWrite(context, "CHANGE_LIFECYCLE", asset.campaignId, db, "Asset not found");
    } catch (error) {
      // Members without the right learn nothing about content they can't read.
      if (error instanceof ForbiddenError && !(await this.isReadableBy(context, asset, db))) {
        throw new NotFoundError("Asset not found", undefined, { cause: error });
      }
      throw error;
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
    if (asset.campaignId === null || !context.actorId) return asset.campaignId === null;

    const campaign = await this.campaignOf(context, asset.campaignId, context.actorId, db);
    const isAdmin = isSysAdminRole(context.systemRole);
    const campaignRole = campaign?.campaignRole ?? null;

    if (!campaign || (!campaignRole && !isAdmin)) return false;

    const access = await this.accessFor(
      {
        actorId: context.actorId,
        isAdmin,
        campaignId: campaign.campaignId,
        rulesetId: campaign.rulesetId,
        campaignRole,
        view: contentViewOf({ isAdmin, campaignRole }),
      },
      db,
    );

    return access.allows("READ", asset, db);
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
   * Global content outside a campaign, as a condition on `assets` for the global list routes:
   * administrators get drafts and active content (archived when asked for), everybody else active
   * content only. `rulesetId` narrows it to what fits that ruleset.
   */
  globalListWhere(
    context: RequestContext,
    filter: { status?: AssetStatus | undefined; rulesetId?: string | undefined },
    db: AppDatabase = this.db,
  ): SQL {
    const statuses: readonly AssetStatus[] = isSysAdminRole(context.systemRole)
      ? filter.status
        ? [filter.status]
        : ["DRAFT", "ACTIVE"]
      : filter.status === undefined || filter.status === "ACTIVE"
        ? ["ACTIVE"]
        : [];

    return this.repository.globalWhere(db, { statuses, rulesetId: filter.rulesetId });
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
    const { visibleIds, hiddenIds } = await this.repository.listVisibility(db, {
      visible: viewer.view === "PLAYER" ? this.visibilityParts(viewer) : [],
      hidden: this.hiddenParts(viewer),
    });
    const uses = await this.repository.listUses(db, viewer.campaignId, [...this.usingTypes()]);
    const authored = { hiddenAssetIds: new Set(hiddenIds), types: this.authoredTypes() };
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
        db,
      );
    }

    const inUseAssetIds = new Set(
      uses
        .filter(({ sourceAssetId }) => readableUsers.has(sourceAssetId))
        .map(({ targetAssetId }) => targetAssetId),
    );

    return new ContentAccess(viewer, visibleAssetIds, inUseAssetIds, deps, authored);
  }

  /** Content private to somebody else, which nobody else reads, administrators included. */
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
    return (await this.repository.listVisibility(db, { visible: [], hidden: this.hiddenParts(viewer) })).hiddenIds;
  }

  private hiddenParts(viewer: Pick<ContentViewer, "actorId" | "campaignId">): SQL[] {
    return [...this.contentTypes.values()].flatMap((type) =>
      type.kind === "AUTHORED"
        ? [type.privacy.hiddenFrom({ campaignId: viewer.campaignId, viewerId: viewer.actorId })]
        : [],
    );
  }

  private visibilityParts(viewer: Pick<ContentViewer, "campaignId" | "actorId">): SQL[] {
    return this.visibilityProviders.map((provider) =>
      provider.visibleIds({ campaignId: viewer.campaignId, actorId: viewer.actorId }),
    );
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

  private authoredTypes(): Set<AssetRow["assetType"]> {
    return new Set([...this.contentTypes.values()].filter((type) => type.kind === "AUTHORED").map((type) => type.assetType));
  }

  /** The search group of each asset of the hits, for the types that have groups (`searchFacets`). */
  async searchFacetsOf(
    hits: readonly { id: string; assetType: AssetRow["assetType"] }[],
    db: AppDatabase,
  ): Promise<Map<string, string>> {
    const facets = new Map<string, string>();

    for (const [assetType, type] of this.contentTypes) {
      const ids = hits.filter((hit) => hit.assetType === assetType).map((hit) => hit.id);

      if (type.searchFacets && ids.length > 0) {
        for (const [id, facet] of await type.searchFacets.of(ids, db)) facets.set(id, facet);
      }
    }

    return facets;
  }

  /** The condition for one search group of a type; null when the type has no groups. */
  searchFacetWhere(assetType: AssetRow["assetType"], facet: string): SQL | null {
    return this.contentTypes.get(assetType)?.searchFacets?.where(facet) ?? null;
  }

  /** The type of the asset lets members write their own content of it (`AUTHORED`). */
  isAuthored(assetType: AssetRow["assetType"]): boolean {
    return this.contentTypes.get(assetType)?.kind === "AUTHORED";
  }

  /** The only account that may know the asset (a private note's author); null otherwise. */
  /** The only account that reads the asset's history (`ContentPrivacy.historyOwner`); null otherwise. */
  async historyOwnerOf(asset: AssetRow, db: AppDatabase): Promise<string | null> {
    const type = this.contentTypes.get(asset.assetType);
    return type?.kind === "AUTHORED" ? type.privacy.historyOwner(asset, db) : null;
  }

  async privateOwnerOf(asset: AssetRow, db: AppDatabase): Promise<string | null> {
    const type = this.contentTypes.get(asset.assetType);
    return type?.kind === "AUTHORED" ? type.privacy.privateOwner(asset, db) : null;
  }


  /** Types whose references keep archived content in use. */
  private usingTypes(): Set<AssetRow["assetType"]> {
    return new Set(
      [...this.contentTypes.values()].filter((type) => type.usesContent).map((type) => type.assetType),
    );
  }

  async listVisibleAssetIds(
    viewer: Pick<ContentViewer, "campaignId" | "actorId">,
    db: AppDatabase = this.db,
  ): Promise<string[]> {
    return (await this.repository.listVisibility(db, { visible: this.visibilityParts(viewer), hidden: [] }))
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
    const rulesetIds = await this.repository.listRulesetIds(db, [asset.id]);

    return { asset, rulesetIds: rulesetIds.get(asset.id) ?? [] };
  }

  // ---------------------------------------------------------------------------
  // Internals
  // ---------------------------------------------------------------------------

  private async requireCampaign(db: AppDatabase, campaignId: string, actorId: string) {
    const campaign = await this.campaignAccess.findCampaignRole(campaignId, actorId, db);

    if (!campaign) {
      throw new NotFoundError("Campaign not found");
    }

    return campaign;
  }

  private async assertFamilyMatches(
    db: AppDatabase,
    assetFamilyId: string,
    assetType: AssetRow["assetType"],
  ): Promise<void> {
    const family = await this.repository.findFamilyById(db, assetFamilyId);

    if (!family) {
      throw new NotFoundError("Asset family not found");
    }

    if (family.assetType !== assetType) {
      throw new ConflictError("Asset family belongs to a different asset type", {
        assetFamilyId,
        familyAssetType: family.assetType,
        assetType,
      });
    }
  }

  /**
   * Returns the ruleset ids after a metadata update, or null when links stay unchanged.
   */
  private async resolveRulesetIdsForUpdate(
    db: AppDatabase,
    input: {
      current: AssetRow;
      nextPolicy: AssetRow["rulesetPolicy"];
      rulesetIds: string[] | undefined;
      actorId: string;
    },
  ): Promise<string[] | null> {
    const policyChanged = input.nextPolicy !== input.current.rulesetPolicy;

    if (input.nextPolicy === "NEUTRAL") {
      return policyChanged || input.rulesetIds !== undefined ? [] : null;
    }

    if (input.current.scope === "SYSTEM") {
      return input.rulesetIds ?? null;
    }

    if (!policyChanged) {
      return null;
    }

    const campaign = await this.requireCampaign(
      db,
      input.current.campaignId as string,
      input.actorId,
    );

    return [campaign.rulesetId];
  }

  private async withConstraintErrors<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      const code = findPgErrorCode(error);

      if (code === "23505") {
        throw new ConflictError("Asset slug is already in use");
      }

      if (code === "23503") {
        throw new NotFoundError("Referenced ruleset, campaign or asset family not found");
      }

      throw error;
    }
  }
}
