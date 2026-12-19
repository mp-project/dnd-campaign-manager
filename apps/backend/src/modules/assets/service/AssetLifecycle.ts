import { randomUUID } from "node:crypto";

import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import type { ContentLanguage } from "#core/content/language";
import type { ContentLicense } from "#core/content/license";
import { findPgErrorCode } from "#core/db/findPgErrorCode";
import type { AppDatabase } from "#core/db/pool";
import { ConflictError, NotFoundError, ValidationError, VersionConflictError } from "#core/error/http/index";
import type { ActionScope, ChangeResult, ListFieldRule } from "#core/history/types";
import { type CreateAssetBaseDto, CreateAssetBaseSchema } from "#src/modules/assets/domain/dto/CreateAssetDto";
import type { UpdateAssetMetadataDto } from "#src/modules/assets/domain/dto/UpdateAssetDto";
import type { AssetRecord, AssetRow, AssetsRepository } from "#src/modules/assets/domain/repository/AssetsRepository";
import { slugify } from "#src/modules/assets/domain/slugify";
import { assertReleasable, type TrackedAsset } from "#src/modules/assets/history/TrackedAsset";
import type { ContentTypeRegistry } from "#src/modules/assets/service/ContentTypeRegistry";

export type AssetCommandInput = {
  assetId: string;
  expectedVersion: number;
};

/**
 * Writes of the shared asset row through the history: creating it for a module's new content,
 * changing its metadata, archiving and restoring it, and the lists other modules keep as fields
 * of the asset. Called inside the caller's action; rights are the caller's.
 */
export class AssetLifecycle {
  constructor(
    private readonly repository: AssetsRepository,
    private readonly trackedAsset: TrackedAsset,
    private readonly campaignAccess: CampaignAccessPort,
    private readonly types: ContentTypeRegistry,
  ) {}

  registerTrackedList(field: string, rule: ListFieldRule, action: string): void {
    const lists = this.trackedAsset.lists as Record<string, ListFieldRule>;

    if (lists[field]) {
      throw new Error(`Tracked asset list '${field}' is already registered`);
    }

    lists[field] = rule;
    this.types.campaignRevertibleActions.add(action);
  }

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

  /** Sets the licence of content; unchanged it writes nothing. */
  async updateLicense(
    scope: ActionScope,
    params: { campaignId: string; assetId: string; license: ContentLicense | null; baseVersion?: number },
  ): Promise<ChangeResult<AssetRow>> {
    return scope.change(this.trackedAsset, params.assetId, (current) => {
      if (current.campaignId !== params.campaignId) throw new NotFoundError("Asset not found");

      return {
        set: { license: params.license },
        ...(params.baseVersion !== undefined ? { baseVersion: params.baseVersion } : {}),
      };
    });
  }

  /** Sets the language of content; unchanged it writes nothing. */
  async updateLanguage(
    scope: ActionScope,
    params: { campaignId: string; assetId: string; language: ContentLanguage | null; baseVersion?: number },
  ): Promise<ChangeResult<AssetRow>> {
    return scope.change(this.trackedAsset, params.assetId, (current) => {
      if (current.campaignId !== params.campaignId) throw new NotFoundError("Asset not found");

      return {
        set: { language: params.language },
        ...(params.baseVersion !== undefined ? { baseVersion: params.baseVersion } : {}),
      };
    });
  }

  /** Sets the group the language versions of content share; unchanged it writes nothing. */
  async updateTranslationGroup(
    scope: ActionScope,
    params: { campaignId: string; assetId: string; translationGroupId: string | null; baseVersion?: number },
  ): Promise<ChangeResult<AssetRow>> {
    return scope.change(this.trackedAsset, params.assetId, (current) => {
      if (current.campaignId !== params.campaignId) throw new NotFoundError("Asset not found");

      return {
        set: { translationGroupId: params.translationGroupId },
        ...(params.baseVersion !== undefined ? { baseVersion: params.baseVersion } : {}),
      };
    });
  }

  /**
   * Makes two pieces of content language versions of each other: the asset joins the other's group.
   * Both are of one kind and state different languages; a group holds one version per language.
   */
  async linkTranslation(
    scope: ActionScope,
    params: { campaignId: string; assetId: string; otherAssetId: string; baseVersion: number },
  ): Promise<ChangeResult<AssetRow>> {
    const rows = await this.repository.findByIdsForUpdate(scope.tx, [params.assetId, params.otherAssetId]);
    const asset = rows.find((row) => row.id === params.assetId && row.campaignId === params.campaignId);
    const other = rows.find((row) => row.id === params.otherAssetId && row.campaignId === params.campaignId);

    if (!asset || !other || asset.id === other.id) throw new NotFoundError("Asset not found");
    if (asset.assetType !== other.assetType) throw new ValidationError("Language versions are of the same kind of content");
    if (!asset.language || !other.language) {
      throw new ConflictError("Both pieces of content need a stated language", { reason: "translationLanguageMissing" });
    }
    const translationGroupId = other.translationGroupId ?? randomUUID();
    const versions = other.translationGroupId
      ? await this.repository.listTranslations(scope.tx, params.campaignId, translationGroupId)
      : [other];

    if (versions.some((version) => version.id !== asset.id && version.language === asset.language)) {
      throw new ConflictError("There is a version in this language already", { reason: "translationLanguageTaken" });
    }
    if (!other.translationGroupId) {
      await this.updateTranslationGroup(scope, { campaignId: params.campaignId, assetId: other.id, translationGroupId });
    }

    return this.updateTranslationGroup(scope, { ...params, translationGroupId });
  }

  /** A copy of content stays under the licence of its source, and in its language. */
  async copyLicenseAndLanguage(scope: ActionScope, params: { campaignId: string; fromAssetId: string; toAssetId: string }): Promise<void> {
    const source = await this.repository.findById(scope.tx, params.fromAssetId);

    if (source?.license) {
      await this.updateLicense(scope, { campaignId: params.campaignId, assetId: params.toAssetId, license: source.license });
    }
    if (source?.language) {
      await this.updateLanguage(scope, { campaignId: params.campaignId, assetId: params.toAssetId, language: source.language });
    }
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
      const campaign = await this.requireCampaign(db, params.campaignId as string, params.actorId);

      if (campaign.kind === "LIBRARY") {
        // Library content names its own rulesets; the library's is only the default.
        const named = data.rulesetIds?.length ? data.rulesetIds : [campaign.rulesetId];
        rulesetIds = data.rulesetPolicy === "RESTRICTED" ? [...new Set(named)] : [];
      } else {
        if (data.rulesetIds !== undefined) {
          throw new ValidationError("Campaign assets always use the campaign ruleset");
        }

        rulesetIds = data.rulesetPolicy === "RESTRICTED" ? [campaign.rulesetId] : [];
      }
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
        (assetType) => this.types.isReleasable(assetType),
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

        const library = await this.libraryOf(db, current, params.actorId);

        if (current.scope === "CAMPAIGN" && !library && rulesetIds !== undefined) {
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
          library,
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

  async deleteBase(scope: ActionScope, params: AssetCommandInput): Promise<void> {
    // Locked first, so nothing can start using the asset while the guards look.
    const [current] = await this.repository.findByIdsForUpdate(scope.tx, [params.assetId]);

    if (!current) {
      throw new NotFoundError("Asset not found");
    }

    if (current.version !== params.expectedVersion) {
      throw new VersionConflictError("The asset was changed by someone else", {
        currentVersion: current.version,
        conflicts: [],
      });
    }

    await this.types.runDeleteGuards(current, scope.tx, scope.context);
    await this.types.runDeleteHooks(scope, current);
    await scope.softDelete(this.trackedAsset, params.assetId);
  }

  async toRecord(db: AppDatabase, asset: AssetRow): Promise<AssetRecord> {
    const rulesetIds = await this.repository.listRulesetIds(db, [asset.id]);

    return { asset, rulesetIds: rulesetIds.get(asset.id) ?? [] };
  }

  /** The library an asset lies in (with its default ruleset), else null. */
  private async libraryOf(db: AppDatabase, asset: AssetRow, actorId: string): Promise<{ defaultRulesetId: string } | null> {
    if (asset.scope !== "CAMPAIGN" || !asset.campaignId) return null;
    const campaign = await this.requireCampaign(db, asset.campaignId, actorId);

    return campaign.kind === "LIBRARY" ? { defaultRulesetId: campaign.rulesetId } : null;
  }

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

  private async resolveRulesetIdsForUpdate(
    db: AppDatabase,
    input: {
      current: AssetRow;
      nextPolicy: AssetRow["rulesetPolicy"];
      rulesetIds: string[] | undefined;
      actorId: string;
      /** The library's default ruleset when the asset lies in a library. */
      library: { defaultRulesetId: string } | null;
    },
  ): Promise<string[] | null> {
    const policyChanged = input.nextPolicy !== input.current.rulesetPolicy;

    if (input.nextPolicy === "NEUTRAL") {
      return policyChanged || input.rulesetIds !== undefined ? [] : null;
    }

    if (input.current.scope === "SYSTEM") {
      return input.rulesetIds ?? null;
    }

    if (input.library) {
      if (input.rulesetIds?.length) return [...new Set(input.rulesetIds)];
      return policyChanged || input.rulesetIds !== undefined ? [input.library.defaultRulesetId] : null;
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
