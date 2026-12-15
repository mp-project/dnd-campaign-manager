import { type SQL, sql } from "drizzle-orm";

import type { PublicService } from "#core/app/publicService";
import { type BindableChoice, choiceBindingProblems } from "#src/modules/classes/domain/ClassProgression";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import type { ContentReadPurpose } from "#core/content/access";
import { campaignRoleOf } from "#core/content/viewer";
import { findPgErrorCode } from "#core/db/findPgErrorCode";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError, NotFoundError, ValidationError } from "#core/error/http/index";
import { withBaseGroup } from "#core/history/baseGroup";
import type { ActionScope } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import { nextFreeCode } from "#core/content/freeCode";
import { warnFallback } from "#core/log/warnFallback";
import type { AssetLinksService } from "#src/modules/asset-links/index";
import {
  ASSET_TYPES,
  assetContentWriter,
  type AssetReference,
  type AssetRow,
  type AssetsService,
  type ContentAccess,
  type ContentReference,
  type ContentWriter,
  RuleContentRules,
  slugify,
  UniqueSystemCodes,
} from "#src/modules/assets/index";
import type {
  ClassDefinition,
  FeatureGrant,
  ProgressionTrack,
} from "#src/modules/classes/domain/dto/ClassDefinitionDto";
import { type CreateClassDto, fillLevels, type ForkClassDto } from "#src/modules/classes/domain/dto/CreateClassDto";
import type { UpdateClassDto } from "#src/modules/classes/domain/dto/UpdateClassDto";
import {
  boundAssetIds,
  collectClassReferences,
  type DefinitionIssue,
  listGrants,
} from "#src/modules/classes/domain/ClassDefinition";
import type {
  ClassRecord,
  ClassRow,
  ClassesRepository,
  ClassWithAsset,
} from "#src/modules/classes/domain/repository/ClassesRepository";
import {
  CLASS_DEFINITION_GROUP,
  createTrackedClass,
  parseClassDefinition,
  type TrackedClass,
} from "#src/modules/classes/history/TrackedClass";
import { checkTypedValue, type FeaturesService } from "#src/modules/features/index";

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

/** Parameter types a progression track of this value type can fill. */
const TRACK_PARAMETER_TYPES: Record<string, readonly string[]> = {
  INTEGER: ["INTEGER", "DECIMAL"],
  BONUS: ["INTEGER", "DECIMAL"],
  DIE: ["DIE"],
  DISTANCE: ["DISTANCE"],
  TEXT: ["TEXT"],
};

const CLASS_CODE_MAX_LENGTH = 100;

/**
 * What another module copies along when a class is copied into a campaign (the subclasses module
 * its subclasses), inside the copy's action. `access` is the copying campaign's catalog view.
 */
type ClassForkStep = (
  scope: ActionScope,
  params: { access: ContentAccess; actorId: string; campaignId: string; source: ClassWithAsset; copy: ClassRecord },
) => Promise<void>;

/** The types of classes for the shared write use cases (`CreateContentUseCase` …). */
export type ClassContent = {
  path: { campaignId: string | null; classId: string };
  found: ClassWithAsset;
  record: ClassRecord;
  create: CreateClassDto;
  update: UpdateClassDto;
};

/**
 * Class definitions: global ones, maintained by administrators per ruleset and usable by every
 * campaign of a fitting ruleset, and custom ones of a campaign. Each class is an asset of type
 * `CLASS`; the asset holds name, summary, status and rulesets, the class row the definition. Actor
 * progression reads classes through this service and stores characters' levels and choices itself.
 */
export class ClassesService {
  public readonly trackedClass: TrackedClass;
  /** Finding, records and edit routes as in the other rule content modules. */
  private readonly content: RuleContentRules<ClassWithAsset, ClassRow>;
  private readonly codes: UniqueSystemCodes<ClassWithAsset>;
  /** Loading and writing for the shared write use cases. */
  public readonly writer: ContentWriter<ClassContent>;
  private readonly forkSteps: ClassForkStep[] = [];
  private readonly spellListSources: ((campaignId: string) => SQL)[] = [];

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: ClassesRepository,
    private readonly assets: PublicService<AssetsService>,
    private readonly links: PublicService<AssetLinksService>,
    private readonly features: PublicService<FeaturesService>,
    private readonly campaignAccess: CampaignAccessPort,
  ) {
    this.content = new RuleContentRules({
      label: "Class",
      routeSegment: "classes",
      rowOf: (found) => found.characterClass,
      repository,
      assets,
    });
    this.codes = new UniqueSystemCodes({
      conflictMessage: "Class code is already used for one of these rulesets",
      repository,
      assets,
    });
    this.trackedClass = createTrackedClass({
      resolveRole: async (campaignId, actorId, tx) =>
        campaignRoleOf(await campaignAccess.findCampaignRole(campaignId, actorId, tx)),
      assertChangeable: async (row, tx) => {
        const asset = await assets.requireAsset(tx, row.assetId);

        if (asset.status === "ARCHIVED") {
          throw new ConflictError("Archived classes cannot be modified", { assetId: asset.id });
        }
      },
    });
    this.writer = assetContentWriter<ClassContent>(assets, {
      requireForWrite: (db, path) => this.requireForWrite(db, path),
      create: (scope, owner, command) => this.createClass(scope, owner, command),
      update: (scope, change) => this.updateClass(scope, change),
      reload: async (db, found) => this.loadRecord(db, await this.requireClass(db, found.characterClass.id)),
    });
  }

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  /** Rows by asset id, whatever their status; for the character modules reading what a character names. */
  findByAssetIds(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, ClassWithAsset>> {
    return this.repository.findByAssetIds(db, assetIds);
  }

  /** The class, or null when it doesn't exist (any scope and status). */
  findById(db: AppDatabase, classId: string): Promise<ClassWithAsset | null> {
    return this.repository.findById(db, classId);
  }

  async requireClass(db: AppDatabase, classId: string): Promise<ClassWithAsset> {
    return this.content.require(db, classId);
  }

  /** A custom class of the campaign; global classes and those of other campaigns are 404. */
  async requireCampaignClass(
    db: AppDatabase,
    path: { campaignId: string; classId: string },
  ): Promise<ClassWithAsset> {
    return this.content.requireIn(db, path.campaignId, path.classId);
  }

  /** A global class; custom classes are 404 here. */
  async requireSystemClass(db: AppDatabase, classId: string): Promise<ClassWithAsset> {
    return this.content.requireIn(db, null, classId);
  }

  /**
   * A class of the campaign the viewer may read for this purpose (`ContentReadPurpose`): `MANAGE`
   * for the routes of the campaign's own classes, `CATALOG` for what the campaign may choose.
   * Archived classes stay in the catalog while the campaign still uses them. Callers inside a
   * transaction pass its handle as `db`.
   */
  async requireReadableClass(
    access: ContentAccess,
    classId: string,
    purpose: ContentReadPurpose,
    db: AppDatabase = this.db,
  ): Promise<ClassWithAsset> {
    return this.content.requireReadable(access, classId, purpose, db);
  }

  /**
   * A class that may be newly chosen in the campaign, for actor progression: in the catalog and
   * active. A class the viewer can read but that isn't active (archived, or a global draft for an
   * administrator) exists but can't be chosen (409); one the viewer can't read is missing (404).
   */
  async requireSelectableClass(
    access: ContentAccess,
    classId: string,
  ): Promise<ClassWithAsset & { definition: ClassDefinition }> {
    const found = await this.requireClass(this.db, classId);

    if (found.asset.status !== "ACTIVE" && (await access.allows("READ", found.asset))) {
      throw new ConflictError("Only active classes can be chosen", {
        classId,
        status: found.asset.status,
      });
    }

    await access.require("CATALOG", found.asset, "Class not found");

    if (found.asset.status !== "ACTIVE") {
      throw new ConflictError("Only active classes can be chosen", {
        classId,
        status: found.asset.status,
      });
    }

    return { ...found, definition: parseClassDefinition(found.characterClass) };
  }

  /**
   * Keeps a class from being changed or archived until the transaction ends, for content that
   * depends on it (subclasses), and returns it as it is then; null if it doesn't exist. The locks
   * are taken in the order a class update takes them (asset, then row), so a concurrent change
   * either finishes first and is seen, or waits until the dependent content is committed and then
   * verifies it again.
   */
  async lockForDependent(db: AppDatabase, classId: string): Promise<ClassWithAsset | null> {
    const unlocked = await this.repository.findById(db, classId);

    if (!unlocked) {
      return null;
    }

    await this.assets.lockForUse([unlocked.asset.id], db);
    await this.repository.lockShared(db, classId);

    return this.repository.findById(db, classId);
  }

  async loadRecord(db: AppDatabase, found: ClassWithAsset): Promise<ClassRecord> {
    return this.content.loadRecord(db, found);
  }

  async loadRecords(db: AppDatabase, items: readonly ClassWithAsset[]): Promise<ClassRecord[]> {
    return this.content.loadRecords(db, items);
  }

  /**
   * Which referenced assets of these classes the viewer may read; used to strip hidden references
   * from the player view. Without access (outside a campaign) only active global assets count.
   */
  async playerReferenceVisibility(
    db: AppDatabase,
    items: readonly ClassWithAsset[],
    access: ContentAccess | null,
  ): Promise<(assetId: string) => boolean> {
    const ids = items.flatMap(({ characterClass }) => {
      const definition = parseClassDefinition(characterClass);

      return [
        ...collectClassReferences(definition).map((item) => item.assetId),
        ...boundAssetIds(listGrants(definition).map(({ grant }) => grant)),
      ];
    });
    return this.assets.referenceVisibility(access, ids, db);
  }

  /**
   * Custom features a released class grants, upgrades to or offers as options, content its grants
   * bind by hand and the spell list it casts from, as a select of `id` (visibility provider).
   * Players of the campaign may see them through the class; global content is visible anyway. Read without parsing the definitions: this
   * runs for every player request in every module, so one stored definition that no longer parses
   * must not break it.
   */
  releasedContentIds(input: { campaignId: string }): SQL {
    const granted = this.assets.campaignAssetsAmong(this.repository.releasedReferencedIdsQuery(input.campaignId), {
      campaignId: input.campaignId,
      types: ["FEATURE"],
    });
    const bound = this.assets.campaignAssetsAmong(this.repository.releasedBoundIdsQuery(input.campaignId), {
      campaignId: input.campaignId,
    });
    return sql`${granted} union ${bound}`;
  }

  /** Edit routes for asset-links, for all custom classes of one request in one query. */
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
   * Global classes are changed by administrators only; custom classes by GMs, editors and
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

  /** The class of a write route: a custom one of the campaign, or a global one without it. */
  async requireForWrite(
    db: AppDatabase,
    path: { campaignId: string | null; classId: string },
  ): Promise<ClassWithAsset> {
    return this.content.requireIn(db, path.campaignId, path.classId);
  }

  /**
   * Registers more custom spell lists released content casts from (subclasses with their own
   * spellcasting), as a select of text `id` per campaign; at module setup.
   */
  registerSpellListSource(source: (campaignId: string) => SQL): void {
    this.spellListSources.push(source);
  }

  /**
   * Custom spell lists active released classes of the campaign (and registered sources) cast from,
   * as a select of text `id`: their spells reach players with them, as if the list were released.
   */
  castingSpellListIdsQuery(campaignId: string): SQL {
    return sql.join(
      [this.repository.releasedSpellListIdsQuery(campaignId), ...this.spellListSources.map((source) => source(campaignId))],
      sql` union `,
    );
  }

  /** Registers what a module copies along with a class (see `ClassForkStep`); at module setup. */
  registerForkStep(step: ClassForkStep): void {
    this.forkSteps.push(step);
  }

  /**
   * A custom copy of a class in the campaign: the asset's fields and the whole definition; the code
   * is the source's with the next free number unless given. Not released, a draft unless asked.
   * Then the registered fork steps copy what belongs to the class (its subclasses).
   */
  async forkClass(
    scope: ActionScope,
    params: { access: ContentAccess; actorId: string; campaignId: string; source: ClassWithAsset },
    input: ForkClassDto,
  ): Promise<ClassRecord> {
    const { characterClass: source, asset } = params.source;
    let code = input.code;

    if (code === undefined) {
      await this.repository.lockCampaignCode(scope.tx, params.campaignId, source.code);
      code = nextFreeCode(
        source.code,
        await this.repository.listCampaignCodesLike(scope.tx, { campaignId: params.campaignId, base: source.code }),
        CLASS_CODE_MAX_LENGTH,
      );
    }

    const copy = await this.createClass(scope, { actorId: params.actorId, campaignId: params.campaignId }, {
      name: input.name ?? asset.title,
      code,
      summary: asset.summary,
      description: source.description,
      maximumLevel: source.maximumLevel,
      hitDie: source.hitDie,
      firstLevelHitPoints: source.firstLevelHitPoints,
      fixedHitPointsPerLevel: source.fixedHitPointsPerLevel,
      subclassSelectionLevel: source.subclassSelectionLevel,
      displayOrder: source.displayOrder,
      status: input.status,
      releasedToPlayers: false,
      ...(asset.sourceReference ? { sourceReference: asset.sourceReference as CreateClassDto["sourceReference"] } : {}),
      rulesetPolicy: asset.rulesetPolicy,
      primaryAbilities: source.primaryAbilities as CreateClassDto["primaryAbilities"],
      proficiencies: source.proficiencies as CreateClassDto["proficiencies"],
      startingEquipment: source.startingEquipment as CreateClassDto["startingEquipment"],
      progressionTracks: source.progressionTracks as CreateClassDto["progressionTracks"],
      levels: source.levels as CreateClassDto["levels"],
      choices: source.choices as CreateClassDto["choices"],
      spellcasting: source.spellcasting as CreateClassDto["spellcasting"],
      multiclass: source.multiclass as CreateClassDto["multiclass"],
    });

    for (const step of this.forkSteps) {
      await step(scope, { ...params, copy });
    }

    return copy;
  }

  /** Asset and class in the transaction of the action; any failure undoes both. */
  async createClass(
    scope: ActionScope,
    params: { actorId: string; campaignId: string | null },
    input: CreateClassDto,
  ): Promise<ClassRecord> {
    const code =
      input.code ?? slugify(input.name, { fallback: "class" }).slice(0, 100).replace(/-+$/, "");
    const { asset } = await this.assets.createBase(
      scope,
      { actorId: params.actorId, campaignId: params.campaignId },
      {
        assetType: "CLASS",
        title: input.name,
        // Codes are unique per scope and ruleset, names may repeat.
        slug: slugify(input.name, { unique: true, fallback: "class" }),
        summary: input.summary ?? null,
        status: input.status,
        releasedToPlayers: input.releasedToPlayers,
        rulesetPolicy: input.rulesetPolicy,
        ...(input.rulesetIds !== undefined ? { rulesetIds: input.rulesetIds } : {}),
        ...(input.assetFamilyId !== undefined ? { assetFamilyId: input.assetFamilyId } : {}),
        ...(input.sourceReference !== undefined ? { sourceReference: input.sourceReference } : {}),
      },
    );
    const definition: ClassDefinition = {
      primaryAbilities: input.primaryAbilities,
      proficiencies: input.proficiencies,
      startingEquipment: input.startingEquipment,
      progressionTracks: input.progressionTracks,
      levels: fillLevels(input.maximumLevel, input.levels),
      choices: input.choices,
      spellcasting: input.spellcasting,
      multiclass: input.multiclass,
    };
    const row = {
      campaignId: params.campaignId,
      assetId: asset.id,
      code,
      description: input.description ?? null,
      maximumLevel: input.maximumLevel,
      hitDie: input.hitDie,
      firstLevelHitPoints: input.firstLevelHitPoints,
      fixedHitPointsPerLevel: input.fixedHitPointsPerLevel,
      subclassSelectionLevel: input.subclassSelectionLevel,
      displayOrder: input.displayOrder,
      ...definition,
    };

    const created = await this.withConstraintErrors(() =>
      scope.create(this.trackedClass, row),
    );

    return this.loadRecord(scope.tx, await this.requireClass(scope.tx, created.id));
  }

  /**
   * Asset fields first, then the class. `merged` names the fields of both that kept a newer value
   * from somebody else. When the rulesets change, code and references are checked again, because
   * the history guard only runs when the class row itself changes.
   */
  async updateClass(
    scope: ActionScope,
    params: { found: ClassWithAsset; actorId: string; command: UpdateClassDto },
  ): Promise<{ record: ClassRecord; merged: string[] }> {
    const { expectedVersion, expectedAssetVersion, ...fields } = params.command;
    const { characterClass, asset } = params.found;
    const merged: string[] = [];

    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Archived classes cannot be modified", { assetId: asset.id });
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
        scope.change(this.trackedClass, characterClass.id, async (current) => ({
          set: await withBaseGroup(scope, this.trackedClass, current, CLASS_DEFINITION_GROUP, set, expectedVersion),
          baseVersion: expectedVersion,
        })),
      );

      merged.push(...result.merged);
    }

    const found = await this.requireClass(scope.tx, characterClass.id);

    return { record: await this.loadRecord(scope.tx, found), merged };
  }

  /**
   * The history compares only the fields that were sent. A client that changes one part sends the
   * others unchanged in its mind, so they are added with their value at its base version: when
   * somebody else changed one of them in the meantime, the group makes that a conflict instead of
   * a mix of two versions.
   */
  /**
   * What the stored definition refers to, for the reference index: the referenced assets and the
   * bound values that are asset ids. Nothing if the definition no longer parses.
   */
  async listContentReferences(asset: AssetRow, db: AppDatabase): Promise<ContentReference[] | null> {
    const found = (await this.repository.findByAssetIds(db, [asset.id])).get(asset.id);

    if (!found) {
      return [];
    }

    let definition: ClassDefinition;

    try {
      definition = parseClassDefinition(found.characterClass);
    } catch (error) {
      // Unknown for now; the stored references stay.
      warnFallback(error, "Stored class definition no longer parses", { assetId: found.asset.id });
      return null;
    }

    const bound = await this.features.collectBoundAssetReferences(
      db,
      listGrants(definition).map(({ levelIndex, grantIndex, grant }) => ({
        ...grant,
        path: ["levels", levelIndex, "featureGrants", grantIndex],
      })),
    );

    return [...collectClassReferences(definition), ...bound].map((reference) => ({
      assetId: reference.assetId,
      path: reference.path,
      kind: "DEFINITION",
    }));
  }

  /**
   * The content check of a class at the end of every action that touched it (see
   * `ContentTypeDefinition.verify`): its global code per ruleset and its references, on the state
   * the action leaves behind, so creating, changing rulesets, undoing and restoring all count.
   */
  async verifyContent(asset: AssetRow, db: AppDatabase): Promise<void> {
    const found = (await this.repository.findByAssetIds(db, [asset.id])).get(asset.id);

    if (!found) {
      return;
    }

    const row = found.characterClass;

    await this.assertSystemCodeFree(db, row);
    await this.assertReferencesValid(db, row, parseClassDefinition(row));
  }


  // ---------------------------------------------------------------------------
  // Rules that need the database
  // ---------------------------------------------------------------------------

  /**
   * Global classes share codes across rulesets (2014 and 2024 barbarian), but two active global
   * classes with the same code must not both be available for one ruleset; a neutral class is
   * available for all of them. Custom classes are kept unique per campaign by an index.
   */
  async assertSystemCodeFree(
    db: AppDatabase,
    row: Pick<ClassRow, "assetId" | "campaignId" | "code"> & { id: string | null },
  ): Promise<void> {
    await this.codes.assertFree(db, row);
  }

  /**
   * Checks the assets a definition refers to and the bindings of granted features. Missing assets
   * and assets of other campaigns are 404; wrong types, unavailable or incompatible assets and
   * bindings that do not fit the feature are 409, with all issues.
   */
  async assertReferencesValid(
    db: AppDatabase,
    row: Pick<ClassRow, "assetId" | "campaignId">,
    definition: ClassDefinition,
  ): Promise<void> {
    const { missing, issues } = await this.collectReferenceIssues(db, row, definition);

    if (missing.length > 0) {
      throw new NotFoundError("Referenced asset not found", { issues: missing });
    }

    if (issues.length > 0) {
      throw new ConflictError("Class definition refers to unavailable assets", { issues });
    }
  }

  /** Every issue of a stored definition, from the schemas to the references; for `validate`. */
  async validateStored(db: AppDatabase, found: ClassWithAsset): Promise<DefinitionIssue[]> {
    let definition: ClassDefinition;

    try {
      definition = parseClassDefinition(found.characterClass);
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
      issues.push({ path: ["status"], message: "The class is archived" });
    }

    try {
      await this.assertSystemCodeFree(db, found.characterClass);
    } catch (error) {
      if (!(error instanceof ConflictError)) {
        throw error;
      }

      issues.push({ path: ["code"], message: error.message });
    }

    const result = await this.collectReferenceIssues(db, found.characterClass, definition);

    return [...issues, ...result.missing, ...result.issues];
  }

  private async collectReferenceIssues(
    db: AppDatabase,
    row: Pick<ClassRow, "assetId" | "campaignId">,
    definition: ClassDefinition,
  ): Promise<{ missing: DefinitionIssue[]; issues: DefinitionIssue[] }> {
    const bindings = await this.collectGrantBindingIssues(
      db,
      listGrants(definition).map(({ grant, levelIndex, grantIndex }) => ({
        grant,
        path: ["levels", levelIndex, "featureGrants", grantIndex],
      })),
      definition.progressionTracks,
      definition.choices,
    );
    const campaignRulesetId =
      row.campaignId === null ? null : await this.campaignAccess.findRulesetId(row.campaignId, db);
    const result = await this.assets.collectReferenceIssues(
      db,
      { assetId: row.assetId, campaignId: row.campaignId, campaignRulesetId },
      [...collectClassReferences(definition), ...bindings.references],
    );

    return { missing: result.missing, issues: [...result.issues, ...bindings.issues] };
  }

  /**
   * Checks the bindings of feature grants against the parameters of the granted features: every
   * required parameter bound, each binding fits its parameter and source. Shared with subclasses,
   * whose grants work the same way (`CLASS_CHOICE` then names a choice of the subclass). Returns
   * the issues and the bound values that are asset references, for the reference check.
   */
  async collectGrantBindingIssues(
    db: AppDatabase,
    grants: readonly { grant: FeatureGrant; path: (string | number)[] }[],
    progressionTracks: readonly Pick<ProgressionTrack, "key" | "valueType">[],
    choices: readonly BindableChoice[],
  ): Promise<{ issues: DefinitionIssue[]; references: AssetReference[] }> {
    const bindingIssues: DefinitionIssue[] = [];
    const references: AssetReference[] = [];
    const parameters = await this.features.listParameters(
      db,
      grants.map(({ grant }) => grant.featureAssetId),
    );
    const tracks = new Map(progressionTracks.map((track) => [track.key, track]));
    const choicesByKey = new Map(choices.map((choice) => [choice.key, choice]));

    for (const { grant, path } of grants) {
      const featureParameters = parameters.get(grant.featureAssetId);

      if (!featureParameters) {
        // Not a feature (or no feature row); the reference check reports it.
        continue;
      }

      const bound = new Set(grant.bindings.map((binding) => binding.parameterKey));

      for (const parameter of featureParameters) {
        if (parameter.required && parameter.defaultValue === null && !bound.has(parameter.key)) {
          bindingIssues.push({
            path: [...path, "bindings"],
            message: `Required parameter '${parameter.key}' is not bound`,
          });
        }
      }

      grant.bindings.forEach((binding, bindingIndex) => {
        const bindingPath = [...path, "bindings", bindingIndex];
        const parameter = featureParameters.find((item) => item.key === binding.parameterKey);
        const report = (message: string) => bindingIssues.push({ path: bindingPath, message });

        if (!parameter) {
          report(`The feature has no parameter '${binding.parameterKey}'`);
          return;
        }

        switch (binding.bindingSource) {
          case "STATIC":
            checkTypedValue(parameter.valueType, binding.staticValue).forEach(report);

            if (parameter.valueType === "ASSET_REF" && typeof binding.staticValue === "string") {
              references.push({
                assetId: binding.staticValue,
                path: [...bindingPath, "staticValue"],
                assetTypes: ASSET_TYPES,
              });
            }

            break;
          case "PROGRESSION_TRACK": {
            const track = tracks.get(binding.trackKey ?? "");

            if (track && !TRACK_PARAMETER_TYPES[track.valueType]?.includes(parameter.valueType)) {
              report(`A ${track.valueType} track cannot fill a ${parameter.valueType} parameter`);
            }

            break;
          }
          case "CLASS_CHOICE": {
            if (parameter.valueType !== "TEXT" && parameter.valueType !== "ASSET_REF") {
              report(`A choice cannot fill a ${parameter.valueType} parameter`);
              break;
            }

            const choice = choicesByKey.get(binding.choiceKey ?? "");

            // A missing choice is the definition's own issue.
            if (choice) choiceBindingProblems(choice, parameter.valueType).forEach(report);
            break;
          }
          case "CONTEXT":
            if (parameter.valueType !== "INTEGER" && parameter.valueType !== "DECIMAL") {
              report(`A context value cannot fill a ${parameter.valueType} parameter`);
            }

            break;
        }
      });
    }

    return { issues: bindingIssues, references };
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
        throw new ConflictError("Class code is already in use", { reason: "codeTaken" }, { cause: error });
      }

      if (code === "23503") {
        throw new NotFoundError("Referenced campaign or asset not found");
      }

      if (code === "23514") {
        throw new ConflictError("The class violates a database constraint");
      }

      throw error;
    }
  }
}
