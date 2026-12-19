import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import type { ContentReadPurpose } from "#core/content/access";
import { campaignRoleOf } from "#core/content/viewer";
import { findPgErrorCode } from "#core/db/findPgErrorCode";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError, NotFoundError, ValidationError } from "#core/error/http/index";
import { withBaseGroup } from "#core/history/baseGroup";
import type { ActionScope } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { grantedContentOf } from "#core/rules/contracts";
import { UUID_PATTERN } from "#core/uuid";
import { warnFallback } from "#core/log/warnFallback";
import type { AssetLinksService } from "#src/modules/asset-links/index";
import {
  assetContentWriter,
  type AssetRow,
  type AssetsService,
  type ContentAccess,
  type ContentProperty,
  type ContentReference,
  type ContentWriter,
  RuleContentRules,
  slugify,
} from "#src/modules/assets/index";
import type { CreateFeatureDto } from "#src/modules/features/domain/dto/CreateFeatureDto";
import type { FeatureGraph } from "#src/modules/features/domain/dto/FeatureDefinitionDto";
import type { UpdateFeatureDto } from "#src/modules/features/domain/dto/UpdateFeatureDto";
import { type FeatureAnswers, featureAnswersOf } from "#src/modules/features/domain/FeatureAnswers";
import {
  collectAssetReferences,
  type DefinitionIssue,
  raisesAbilityScore,
  usesAbilityScores,
  usesClassLevel,
} from "#src/modules/features/domain/FeatureDefinition";
import {
  type ActorSnapshot,
  evaluateFeatureEffects,
  type EvaluatedEffects,
  FeatureBindingError,
  type FeatureBindings,
  resolveFeatureGraph,
  type ResolvedFeatureGraph,
} from "#src/modules/features/domain/FeatureResolver";
import { FEATURE_GRAPH_PARTS } from "#src/modules/features/domain/entities/FeaturesTable";
import type {
  FeatureRecord,
  FeatureRow,
  FeaturesRepository,
  FeatureWithAsset,
} from "#src/modules/features/domain/repository/FeaturesRepository";
import {
  createTrackedFeature,
  parseFeatureGraph,
  type TrackedFeature,
} from "#src/modules/features/history/TrackedFeature";
import { FeatureResolutionCache } from "#src/modules/features/service/FeatureResolutionCache";

const ASSET_FIELD_NAMES: Record<string, string> = { title: "name" };
const ASSET_FIELDS = [
  "releasedToPlayers",
  "name",
  "summary",
  "status",
  "sourceReference",
  "rulesetPolicy",
  "rulesetIds",
  "assetFamilyId",
] as const;

/** Upper bound of supersede steps followed when looking for cycles. */
const MAX_SUPERSEDE_CHAIN = 200;

/** See `FeaturesService.inspectFeatures`. */
type FeatureInspection =
  | {
      valid: true;
      parameters: FeatureGraph["parameters"];
      raisesAbilityScore: boolean;
      usesClassLevel: boolean;
    }
  | { valid: false };

/** What a feature does that referring content may forbid (see `ContentReference.forbids`). */
export const FEATURE_PROPERTIES = {
  raisesAbilityScore: { code: "RAISES_ABILITY_SCORE", phrase: "raises ability scores" },
  usesClassLevel: { code: "USES_CLASS_LEVEL", phrase: "depends on a class level" },
} as const;

/** The types of features for the shared write use cases (`CreateContentUseCase` …). */
export type FeatureContent = {
  path: { campaignId: string | null; featureId: string };
  found: FeatureWithAsset;
  record: FeatureRecord;
  create: CreateFeatureDto;
  update: UpdateFeatureDto;
};

/** One applied feature of an actor: its row and its resolution, as `evaluateEffects` combines them. */
export type FeatureInstance = { found: FeatureWithAsset; resolved: ResolvedFeatureGraph };

/**
 * Feature definitions: global ones, maintained by administrators per ruleset, and custom ones of a
 * campaign. Each feature is an asset of type `FEATURE`; the asset holds name, summary, status and
 * rulesets, the feature row the definition. The service computes values only; source modules store
 * grants and bindings and change actor state themselves.
 */
export class FeaturesService {
  public readonly trackedFeature: TrackedFeature;
  /** Finding, records and edit routes as in the other rule content modules. */
  private readonly content: RuleContentRules<FeatureWithAsset, FeatureRow>;
  /** Loading and writing for the shared write use cases. */
  public readonly writer: ContentWriter<FeatureContent>;
  public readonly cache = new FeatureResolutionCache();

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: FeaturesRepository,
    private readonly assets: PublicService<AssetsService>,
    private readonly links: PublicService<AssetLinksService>,
    private readonly campaignAccess: CampaignAccessPort,
  ) {
    this.content = new RuleContentRules({
      label: "Feature",
      routeSegment: "features",
      rowOf: (found) => found.feature,
      repository,
      assets,
    });
    this.trackedFeature = createTrackedFeature({
      resolveRole: async (campaignId, actorId, tx) =>
        campaignRoleOf(await campaignAccess.findCampaignRole(campaignId, actorId, tx)),
      assertChangeable: async (row, tx) => {
        const asset = await assets.requireAsset(tx, row.assetId);

        if (asset.status === "ARCHIVED") {
          throw new ConflictError("Archived features cannot be modified", { assetId: asset.id });
        }
      },
    });
    this.writer = assetContentWriter<FeatureContent>(assets, {
      requireForWrite: (db, path) => this.requireForWrite(db, path),
      create: (scope, owner, command) => this.createFeature(scope, owner, command),
      update: (scope, change) => this.updateFeature(scope, change),
      reload: async (db, found) => this.loadRecord(db, await this.requireFeature(db, found.feature.id)),
    });
  }

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  /** The features of these assets (deleted ones missing), for modules that build on them. */
  findByAssetIds(
    db: AppDatabase,
    assetIds: readonly string[],
    options: { lock?: "share" } = {},
  ): Promise<Map<string, FeatureWithAsset>> {
    return this.repository.findByAssetIds(db, assetIds, options);
  }

  async requireFeature(db: AppDatabase, featureId: string): Promise<FeatureWithAsset> {
    return this.content.require(db, featureId);
  }

  /** A custom feature of the campaign; global features and those of other campaigns are 404. */
  async requireCampaignFeature(
    db: AppDatabase,
    path: { campaignId: string; featureId: string },
  ): Promise<FeatureWithAsset> {
    return this.content.requireIn(db, path.campaignId, path.featureId);
  }

  /**
   * A feature of the campaign the viewer may read for this purpose (`ContentReadPurpose`): `MANAGE`
   * for the routes of the campaign's own features, `CATALOG` for what the campaign may use.
   */
  async requireReadableFeature(
    access: ContentAccess,
    featureId: string,
    purpose: ContentReadPurpose,
  ): Promise<FeatureWithAsset> {
    return this.content.requireReadable(access, featureId, purpose, this.db);
  }

  async loadRecord(db: AppDatabase, found: FeatureWithAsset): Promise<FeatureRecord> {
    return this.content.loadRecord(db, found);
  }

  async loadRecords(db: AppDatabase, items: readonly FeatureWithAsset[]): Promise<FeatureRecord[]> {
    return this.content.loadRecords(db, items);
  }

  /**
   * Which referenced assets of these features the viewer may see, for the player view; outside a
   * campaign (`access` null) only active global ones (`AssetsService.referenceVisibility`).
   */
  async playerReferenceVisibility(
    db: AppDatabase,
    items: readonly FeatureWithAsset[],
    access: ContentAccess | null,
  ): Promise<(assetId: string) => boolean> {
    const ids = items.flatMap(({ feature }) =>
      collectAssetReferences(parseFeatureGraph(feature)).map((reference) => reference.assetId),
    );

    return this.assets.referenceVisibility(access, ids, db);
  }

  /**
   * Parameters of the features behind these assets, for source modules that bind them. Assets
   * without an active feature row are missing from the result.
   */
  async listParameters(
    db: AppDatabase,
    assetIds: readonly string[],
  ): Promise<Map<string, FeatureGraph["parameters"]>> {
    const found = await this.repository.findByAssetIds(db, assetIds);

    return new Map(
      [...found].map(([assetId, { feature }]) => [assetId, parseFeatureGraph(feature).parameters]),
    );
  }

  /**
   * The choices of features with their names, by feature asset; for a character naming what is
   * still to choose. A stored graph that no longer parses has none.
   */
  async choicesOf(
    db: AppDatabase,
    assetIds: readonly string[],
  ): Promise<Map<string, { name: string; choices: FeatureGraph["choices"] }>> {
    const found = await this.repository.findByAssetIds(db, assetIds);
    const result = new Map<string, { name: string; choices: FeatureGraph["choices"] }>();

    for (const [assetId, { asset, feature }] of found) {
      try {
        result.set(assetId, { name: asset.title, choices: parseFeatureGraph(feature).choices });
      } catch (error) {
        // An unparsable stored graph offers nothing to choose; the character shows the feature as it is.
        warnFallback(error, "feature choices skipped", { featureAssetId: assetId });
        result.set(assetId, { name: asset.title, choices: [] });
      }
    }

    return result;
  }

  /**
   * What source modules need to know about features they grant, from one query that parses each
   * graph once: the parameters, whether the effects raise an ability score (`raisesAbilityScore`)
   * and whether the definition depends on a class level (`usesClassLevel`). A stored graph that no
   * longer parses is reported as invalid instead of failing the caller. With `lock: true` the
   * features stay locked (shared) until the transaction ends, so a concurrent change or archive
   * waits instead of slipping past the caller's checks. Missing ids are missing from the result.
   */
  /**
   * Asset ids bound statically to `ASSET_REF` parameters of granted features, for the reference
   * index of the modules that grant them (classes, species …). Values bound to other parameters
   * are no references, even when they look like ids. Grants of features whose stored definition no
   * longer parses report nothing.
   */
  async collectBoundAssetReferences(
    db: AppDatabase,
    grants: readonly {
      featureAssetId: string;
      bindings: readonly { parameterKey: string; bindingSource: string; staticValue?: unknown }[];
      path: readonly (string | number)[];
    }[],
  ): Promise<{ assetId: string; path: (string | number)[] }[]> {
    const inspected = await this.inspectFeatures(
      db,
      grants.map((grant) => grant.featureAssetId),
    );

    return grants.flatMap((grant) => {
      const feature = inspected.get(grant.featureAssetId);
      const assetParameters = new Set(
        feature?.valid
          ? feature.parameters
              .filter((parameter) => parameter.valueType === "ASSET_REF")
              .map((parameter) => parameter.key)
          : [],
      );

      return grant.bindings.flatMap((binding, bindingIndex) =>
        binding.bindingSource === "STATIC" &&
        assetParameters.has(binding.parameterKey) &&
        typeof binding.staticValue === "string" &&
        UUID_PATTERN.test(binding.staticValue)
          ? [{ assetId: binding.staticValue, path: [...grant.path, "bindings", bindingIndex, "staticValue"] }]
          : [],
      );
    });
  }

  async inspectFeatures(
    db: AppDatabase,
    assetIds: readonly string[],
    options: { lock?: boolean } = {},
  ): Promise<Map<string, FeatureInspection>> {
    const found = await this.repository.findByAssetIds(
      db,
      assetIds,
      options.lock ? { lock: "share" } : {},
    );
    const result = new Map<string, FeatureInspection>();

    for (const [assetId, { feature }] of found) {
      let graph: FeatureGraph;

      try {
        graph = parseFeatureGraph(feature);
      } catch (error) {
        // Reported to the caller as an invalid feature.
        warnFallback(error, "Stored feature graph no longer parses", { assetId });
        result.set(assetId, { valid: false });
        continue;
      }

      result.set(assetId, {
        valid: true,
        parameters: graph.parameters,
        raisesAbilityScore: raisesAbilityScore(graph),
        usesClassLevel: usesClassLevel(graph),
      });
    }

    return result;
  }

  /** Edit routes for asset-links, for all custom features of one request in one query. */
  async findEditRoutes(
    input: { campaignId: string | null; assetIds: readonly string[] },
    db: AppDatabase,
  ): Promise<Map<string, string>> {
    return this.content.findEditRoutes(input, db);
  }

  // ---------------------------------------------------------------------------
  // Writing
  // ---------------------------------------------------------------------------

  /**
   * Global features are changed by administrators only; custom features by GMs, editors and
   * administrators of the campaign. Non-members get 404.
   */
  async assertCanWrite(
    context: RequestContext,
    campaignId: string | null,
    db: AppDatabase,
  ): Promise<string> {
    return this.assets.assertCanWrite(context, "EDIT", campaignId, db);
  }

  /** Id of the acting user, after `assertCanWrite` checked the rights. */
  actorIdOf(context: RequestContext): string {
    return this.assets.assertAuthenticated(context);
  }

  /** The feature of a write route: a custom one of the campaign, or a global one without it. */
  async requireForWrite(
    db: AppDatabase,
    path: { campaignId: string | null; featureId: string },
  ): Promise<FeatureWithAsset> {
    return this.content.requireIn(db, path.campaignId, path.featureId);
  }

  /** Asset and feature in the transaction of the action; any failure undoes both. */
  async createFeature(
    scope: ActionScope,
    params: { actorId: string; campaignId: string | null },
    input: CreateFeatureDto,
  ): Promise<FeatureRecord> {
    const code = input.code ?? slugify(input.name, { fallback: "feature" }).slice(0, 100).replace(/-+$/, "");
    const { asset } = await this.assets.createBase(
      scope,
      { actorId: params.actorId, campaignId: params.campaignId },
      {
        assetType: "FEATURE",
        title: input.name,
        // Codes are unique per scope, names may repeat.
        slug: slugify(input.name, { unique: true, fallback: "feature" }),
        summary: input.summary ?? null,
        status: input.status,
        releasedToPlayers: input.releasedToPlayers,
        rulesetPolicy: input.rulesetPolicy,
        ...(input.rulesetIds !== undefined ? { rulesetIds: input.rulesetIds } : {}),
        ...(input.assetFamilyId !== undefined ? { assetFamilyId: input.assetFamilyId } : {}),
        ...(input.sourceReference !== undefined ? { sourceReference: input.sourceReference } : {}),
      },
    );
    const graph: FeatureGraph = {
      sections: input.sections,
      parameters: input.parameters,
      choices: input.choices,
      resources: input.resources,
      scalingTracks: input.scalingTracks,
      activations: input.activations,
      effects: input.effects,
      supersedes: input.supersedes,
    };

    const feature = await this.withConstraintErrors(() =>
      scope.create(this.trackedFeature, {
        campaignId: params.campaignId,
        assetId: asset.id,
        code,
        featureType: input.featureType,
        description: input.description ?? null,
        stackingMode: input.stackingMode,
        ...graph,
      }),
    );

    return this.loadRecord(scope.tx, await this.requireFeature(scope.tx, feature.id));
  }

  /**
   * Asset fields first, then the feature. `merged` names the fields of both that kept a newer value
   * from somebody else. References are checked at the end of the action (`verifyContent`).
   */
  async updateFeature(
    scope: ActionScope,
    params: { found: FeatureWithAsset; actorId: string; command: UpdateFeatureDto },
  ): Promise<{ record: FeatureRecord; merged: string[] }> {
    const { expectedVersion, expectedAssetVersion, ...fields } = params.command;
    const { feature, asset } = params.found;
    const merged: string[] = [];

    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Archived features cannot be modified", { assetId: asset.id });
    }

    const assetPatch = Object.fromEntries(
      ASSET_FIELDS.filter((key) => fields[key] !== undefined).map((key) => [
        key === "name" ? "title" : key,
        fields[key],
      ]),
    );

    if (Object.keys(assetPatch).length > 0) {
      const result = await this.assets.updateMetadata(scope, {
        assetId: asset.id,
        expectedVersion: expectedAssetVersion,
        actorId: params.actorId,
        patch: assetPatch,
      });

      merged.push(...result.merged.map((field) => ASSET_FIELD_NAMES[field] ?? field));
    }

    const set = Object.fromEntries(
      Object.entries(fields).filter(
        ([key, value]) =>
          value !== undefined && !(ASSET_FIELDS as readonly string[]).includes(key),
      ),
    );

    if (Object.keys(set).length > 0) {
      const result = await this.withConstraintErrors(() =>
        scope.change(this.trackedFeature, feature.id, async (current) => ({
          set: await withBaseGroup(scope, this.trackedFeature, current, FEATURE_GRAPH_PARTS, set, expectedVersion),
          baseVersion: expectedVersion,
        })),
      );

            merged.push(...result.merged);
    }

    const found = await this.requireFeature(scope.tx, feature.id);

    return { record: await this.loadRecord(scope.tx, found), merged };
  }

  /**
   * The history compares only the fields that were sent. A client that changes one rule part sends
   * the others unchanged in its mind, so they are added with their value at its base version: when
   * somebody else changed one of them in the meantime, the group makes that a conflict instead of
   * a mix of two versions.
   */
  /** What the stored definition refers to, for the reference index; nothing if it no longer parses. */
  async listContentReferences(
    asset: AssetRow,
    db: AppDatabase,
  ): Promise<ContentReference[] | null> {
    const found = (await this.repository.findByAssetIds(db, [asset.id])).get(asset.id);

    if (!found) {
      return [];
    }

    try {
      return collectAssetReferences(parseFeatureGraph(found.feature)).map((reference) => ({
        assetId: reference.assetId,
        path: reference.path,
        kind: reference.kind,
      }));
    } catch (error) {
      // Unknown for now; the stored references stay.
      warnFallback(error, "Stored feature graph no longer parses", { assetId: found.asset.id });
      return null;
    }
  }

  /**
   * The content check of a feature at the end of every action that touched it (see
   * `ContentTypeDefinition.verify`): its references, on the state the action leaves behind. What
   * referring content forbids is checked by the kernel against `listContentProperties`.
   */
  async verifyContent(asset: AssetRow, db: AppDatabase): Promise<void> {
    const found = (await this.repository.findByAssetIds(db, [asset.id])).get(asset.id);

    if (!found) {
      return;
    }

    await this.assertReferencesValid(db, found.feature, parseFeatureGraph(found.feature));
  }

  /** What the stored definition does that referring content may forbid; see `FEATURE_PROPERTIES`. */
  async listContentProperties(asset: AssetRow, db: AppDatabase): Promise<ContentProperty[]> {
    const found = (await this.repository.findByAssetIds(db, [asset.id])).get(asset.id);

    if (!found) {
      return [];
    }

    const graph = parseFeatureGraph(found.feature);

    return [
      ...(raisesAbilityScore(graph) ? [FEATURE_PROPERTIES.raisesAbilityScore] : []),
      ...(usesClassLevel(graph) ? [FEATURE_PROPERTIES.usesClassLevel] : []),
    ];
  }

  // ---------------------------------------------------------------------------
  // Rules that need the database
  // ---------------------------------------------------------------------------

  /**
   * Checks the assets a definition refers to. Missing assets and assets of other campaigns are
   * 404; unavailable, incompatible or cyclic ones 409, with all issues.
   */
  async assertReferencesValid(
    db: AppDatabase,
    row: Pick<FeatureRow, "assetId" | "campaignId">,
    graph: FeatureGraph,
  ): Promise<void> {
    const { missing, issues } = await this.collectReferenceIssues(db, row, graph);

    if (missing.length > 0) {
      throw new NotFoundError("Referenced asset not found", { issues: missing });
    }

    if (issues.length > 0) {
      throw new ConflictError("Feature definition refers to unavailable assets", { issues });
    }
  }

  /** Every issue of a stored definition, from the schemas to the references; for `validate`. */
  async validateStored(db: AppDatabase, found: FeatureWithAsset): Promise<DefinitionIssue[]> {
    let graph: FeatureGraph;

    try {
      graph = parseFeatureGraph(found.feature);
    } catch (error) {
      if (error instanceof ValidationError) {
        const details = (error as ValidationError & { details?: unknown }).details;

        return Array.isArray(details)
          ? details.map((issue: { path?: (string | number)[]; message?: string }) => ({
              path: (issue.path ?? []).map((segment) =>
                typeof segment === "number" ? segment : String(segment),
              ),
              message: issue.message ?? "Invalid",
            }))
          : [{ path: [], message: error.message }];
      }

      throw error;
    }

    const issues: DefinitionIssue[] = [];

    if (found.asset.status === "ARCHIVED") {
      issues.push({ path: ["status"], message: "The feature is archived" });
    }

    const result = await this.collectReferenceIssues(db, found.feature, graph);

    return [...issues, ...result.missing, ...result.issues];
  }

  private async collectReferenceIssues(
    db: AppDatabase,
    row: Pick<FeatureRow, "assetId" | "campaignId">,
    graph: FeatureGraph,
  ): Promise<{ missing: DefinitionIssue[]; issues: DefinitionIssue[] }> {
    const references = collectAssetReferences(graph);
    const missing: DefinitionIssue[] = [];
    const issues: DefinitionIssue[] = [];

    if (references.length === 0) {
      return { missing, issues };
    }

    const referenced = await this.assets.findMany(
      references.map((reference) => reference.assetId),
      db,
    );
    // Global and library features may only rely on content valid wherever they are valid.
    const checksRulesets = await this.assets.namesOwnRulesets(db, row.campaignId);
    const ownRulesets = checksRulesets ? await this.ownRulesets(db, row.assetId) : null;

    for (const reference of references) {
      const target = referenced.get(reference.assetId);

      if (!target || target.campaignId !== row.campaignId) {
        missing.push({ path: reference.path, message: "Asset not found" });
        continue;
      }

      if (reference.kind === "SUPERSEDES") {
        if (target.assetType !== "FEATURE") {
          issues.push({ path: reference.path, message: "Only features can be superseded" });
          continue;
        }

        if (target.id === row.assetId) {
          issues.push({ path: reference.path, message: "A feature cannot supersede itself" });
          continue;
        }
      }

      if (reference.assetTypes && !reference.assetTypes.includes(target.assetType)) {
        issues.push({ path: reference.path, message: "The asset has the wrong type for this grant" });
        continue;
      }

      if (target.status === "ARCHIVED") {
        issues.push({ path: reference.path, message: "The asset is archived" });
        continue;
      }

      if (row.campaignId === null && (target.scope !== "SYSTEM" || target.status !== "ACTIVE")) {
        issues.push({ path: reference.path, message: "Global features can only refer to active global assets" });
        continue;
      }

      if (checksRulesets && !(await this.coversRulesets(db, target, ownRulesets))) {
        issues.push({ path: reference.path, message: "The asset is not available for the rulesets of the feature" });
      }
    }

    const targets = graph.supersedes.map((item) => item.targetAssetId);

    if (issues.length === 0 && missing.length === 0 && (await this.reaches(db, targets, row.assetId))) {
      issues.push({ path: ["supersedes"], message: "Superseding would form a cycle" });
    }

    return { missing, issues };
  }

  /** Rulesets of the feature's own asset; null for a neutral asset. */
  private async ownRulesets(db: AppDatabase, assetId: string): Promise<string[] | null> {
    const asset = await this.assets.requireAsset(db, assetId);

    if (asset.rulesetPolicy === "NEUTRAL") {
      return null;
    }

    return (await this.assets.listRulesetIds(db, [assetId])).get(assetId) ?? [];
  }

  /** A neutral target fits everything; a restricted one must cover every ruleset of the feature. */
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
      (await this.assets.listRulesetIds(db, [target.id])).get(target.id) ?? [],
    );

    return rulesets.every((rulesetId) => targetRulesets.has(rulesetId));
  }

  /** Whether following supersede targets from `start` leads back to `assetId`. */
  private async reaches(db: AppDatabase, start: readonly string[], assetId: string): Promise<boolean> {
    const seen = new Set<string>();
    let frontier = [...new Set(start)];

    while (frontier.length > 0 && seen.size < MAX_SUPERSEDE_CHAIN) {
      if (frontier.includes(assetId)) {
        return true;
      }

      frontier.forEach((id) => seen.add(id));

      const found = await this.repository.findByAssetIds(db, frontier);
      const next = new Set<string>();

      for (const { feature } of found.values()) {
        for (const item of feature.supersedes as { targetAssetId: string }[]) {
          if (!seen.has(item.targetAssetId)) {
            next.add(item.targetAssetId);
          }
        }
      }

      frontier = [...next];
    }

    return false;
  }

  // ---------------------------------------------------------------------------
  // Resolving
  // ---------------------------------------------------------------------------

  /**
   * Binds parameters, choices and scaling for one actor. Assets chosen through a filter must be of
   * an allowed type and available in the campaign; players may only choose what they can see.
   * Results are cached by feature version, ruleset, bindings and actor. Callers inside a
   * transaction pass its handle as `db`.
   */
  async resolveFeature(
    found: FeatureWithAsset,
    input: {
      access: ContentAccess;
      bindings: FeatureBindings;
      actor: ActorSnapshot;
      db?: AppDatabase | undefined;
    },
  ): Promise<ResolvedFeatureGraph> {
    const graph = parseFeatureGraph(found.feature);
    const allowedSelections = await this.checkAssetSelections(graph, input);
    const key = FeatureResolutionCache.keyOf({
      featureId: found.feature.id,
      assetId: found.asset.id,
      version: found.feature.version,
      assetVersion: found.asset.version,
      rulesetId: input.access.viewer.rulesetId,
      bindings: input.bindings,
      actor: input.actor,
      // What a viewer may choose differs, e.g. between GM and player, so it is part of the key.
      allowedSelections: [...allowedSelections].sort(),
    });
    const cached = this.cache.get(key);

    if (cached) {
      return cached;
    }

    let resolved: ResolvedFeatureGraph;

    try {
      resolved = resolveFeatureGraph(graph, input.bindings, input.actor, allowedSelections);
    } catch (error) {
      if (error instanceof FeatureBindingError) {
        throw new ValidationError(error.message, error.issues);
      }

      throw error;
    }

    this.cache.set(key, [found.feature.id, found.asset.id], resolved);

    return resolved;
  }

  /** Several features of one actor, combined; for source modules. Pure apart from the lookups. */
  evaluateEffects(
    instances: readonly {
      found: FeatureWithAsset;
      resolved: ResolvedFeatureGraph;
    }[],
  ): EvaluatedEffects {
    return evaluateFeatureEffects(
      instances.map(({ found, resolved }) => ({
        assetId: found.asset.id,
        stackingMode: found.feature.stackingMode,
        supersedes: parseFeatureGraph(found.feature).supersedes,
        resolved,
      })),
    );
  }

  /** Whether any of the features is calculated with ability scores, so it has to be resolved again when they change. */
  readsAbilityScores(instances: readonly FeatureInstance[]): boolean {
    return instances.some(({ found }) => usesAbilityScores(parseFeatureGraph(found.feature)));
  }

  /**
   * What applied features give a character beyond their totals, per feature asset: the spells and
   * item proficiencies their passive effects grant, and what the answers to their choices give
   * (`featureAnswersOf`).
   */
  async contentGivenBy(instances: readonly FeatureInstance[], db: AppDatabase): Promise<Map<string, FeatureAnswers>> {
    const selected = instances.flatMap(({ resolved }) =>
      resolved.choices.flatMap((choice) => choice.selections.flatMap((selection) => (selection.assetId ? [selection.assetId] : []))),
    );
    const assets = await this.assets.findMany([...new Set(selected)], db);
    const evaluated = this.evaluateEffects(instances);
    const given = new Map<string, FeatureAnswers>();

    for (const [index, { found, resolved }] of instances.entries()) {
      if (evaluated.instances[index]?.status === "REPLACED") continue;
      const answers = featureAnswersOf(parseFeatureGraph(found.feature).choices, resolved, (assetId) => assets.get(assetId)?.assetType);
      const entry = given.get(found.asset.id) ?? { skills: [], languages: [], spellAssetIds: [], itemAssetIds: [] };

      entry.skills.push(...answers.skills);
      entry.languages.push(...answers.languages);
      entry.spellAssetIds.push(...answers.spellAssetIds);
      entry.itemAssetIds.push(...answers.itemAssetIds);

      for (const effect of evaluated.effects.filter((candidate) => candidate.index === index)) {
        const granted = effect.activationKey === null && effect.applies === "TRUE" ? grantedContentOf(effect.payload) : null;

        if (granted) (granted.assetTypes.includes("SPELL") ? entry.spellAssetIds : entry.itemAssetIds).push(granted.assetId);
      }

      given.set(found.asset.id, entry);
    }

    return given;
  }

  private async checkAssetSelections(
    graph: FeatureGraph,
    input: {
      access: ContentAccess;
      bindings: FeatureBindings;
      db?: AppDatabase | undefined;
    },
  ): Promise<Set<string>> {
    const db = input.db ?? this.db;
    const candidates = new Map<string, Set<string>>();

    for (const choice of graph.choices) {
      if (!choice.optionFilter) {
        continue;
      }

      const codes = new Set(choice.options.map((option) => option.code));

      for (const entry of input.bindings.choices?.[choice.key] ?? []) {
        if (!codes.has(entry)) {
          const types = candidates.get(entry) ?? new Set<string>();

          choice.optionFilter.assetTypes.forEach((type) => types.add(type));
          candidates.set(entry, types);
        }
      }
    }

    // Entries are option codes or asset ids; free text is no asset and must not reach the uuid column.
    const entries = [...candidates.keys()].filter((entry) => UUID_PATTERN.test(entry));
    const assets = await this.assets.findMany(entries, db);
    // Newly chosen: active, of an allowed type and in what the campaign may use.
    const eligible = [...assets.values()].filter(
      (asset) => candidates.get(asset.id)?.has(asset.assetType) === true && asset.status === "ACTIVE",
    );

    return input.access.readableIds("CATALOG", eligible);
  }

  // ---------------------------------------------------------------------------
  // Usages
  // ---------------------------------------------------------------------------

  async getUsages(access: ContentAccess, assetId: string) {
    return this.links.getUsages(access, assetId);
  }

  private async withConstraintErrors<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      const code = findPgErrorCode(error);

      if (code === "23505") {
        throw new ConflictError("Feature code is already in use", { reason: "codeTaken" }, { cause: error });
      }

      if (code === "23503") {
        throw new NotFoundError("Referenced campaign or asset not found");
      }

      if (code === "23514") {
        throw new ConflictError("The feature violates a database constraint");
      }

      throw error;
    }
  }
}
