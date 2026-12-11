import { ConflictError } from "#core/error/http/index";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import type { RequestContext } from "#core/http/requestContext";
import type { ActionVerifier, TouchedEntity } from "#core/history/types";
import type {
  AssetRow,
  AssetsRepository,
  StoredAssetReference,
} from "#src/modules/assets/domain/repository/AssetsRepository";
import { ASSET_ENTITY_TYPE } from "#src/modules/assets/history/TrackedAsset";
import type { ContentTypeRegistry } from "#src/modules/assets/service/ContentTypeRegistry";

/** Asset fields that change what content is valid: status and the rulesets it is for. */
const CONTENT_ASSET_FIELDS = new Set(["status", "rulesetIds", "rulesetPolicy", "deletedAt"]);

/**
 * The asset whose content a touched row changed, if any: a created or deleted asset, a changed
 * status or rulesets, or a row that is part of the asset's content (not links, media, tags or a new name,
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
const CONTENT_REFERENCE_INDEX_VERSION = 3;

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

/**
 * `asset_references`: what stored content refers to, derived from the registered content types
 * (`ContentTypeDefinition.references`). The verifier keeps it current at the end of every action
 * and runs the checks that need it (type verification, forbidden properties, archive guards,
 * dependent content); `ensureUpToDate` rebuilds it when its rules changed.
 */
export class ReferenceIndex {
  /** The rebuild running in this process, if any. */
  private run: Promise<boolean> | undefined;

  constructor(
    private readonly db: AppDatabase,
    private readonly transactionManager: TransactionManager,
    private readonly repository: AssetsRepository,
    private readonly types: ContentTypeRegistry,
    /** `AssetsService.readableAmong`: what of `items` the actor reads, for refusals naming content. */
    private readonly readableAmong: (
      context: RequestContext,
      items: readonly AssetRow[],
      db: AppDatabase,
    ) => Promise<Set<string>>,
  ) {}

  async rebuild(options: { batchSize?: number } = {}): Promise<number> {
    const batchSize = options.batchSize ?? REFERENCE_REBUILD_BATCH;
    const assetTypes = this.types.referencingTypes();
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
        this.store(await this.repository.findByIdsForUpdate(tx, ids), tx),
      );

      count += ids.length;
      after = ids[ids.length - 1] ?? null;

      if (ids.length < batchSize) {
        return count;
      }
    }
  }

  ensureUpToDate(): Promise<boolean> {
    this.run ??= this.bringUpToDate().finally(() => {
      this.run = undefined;
    });

    return this.run;
  }

  private async bringUpToDate(): Promise<boolean> {
    if ((await this.repository.findReferenceIndexVersion(this.db)) === CONTENT_REFERENCE_INDEX_VERSION) {
      return false;
    }

    await this.rebuild();
    await this.repository.updateReferenceIndexVersion(this.db, CONTENT_REFERENCE_INDEX_VERSION);

    return true;
  }

  /**
   * Verifies the content an action touched, once at its end (see `ContentTypeDefinition.verify`).
   * Registered with the history as an action verifier by the assets module.
   */
  readonly verifier: ActionVerifier = {
    name: "content",
    verify: async (touched, db, context) => {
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
      await this.store(changed, db);

      // Who refers to the changed assets, for all of them at once (only types that report
      // properties a referrer may forbid).
      const referrers = await this.repository.listReferencingMany(
        db,
        changed
          .filter((asset) => asset.status !== "ARCHIVED" && this.types.get(asset.assetType)?.properties)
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
          await this.types.get(asset.assetType)?.verify?.(asset, db);
          await this.assertAllowedByReferrers(asset, referrers.get(asset.id) ?? [], db, context);
        } else if (archived.has(asset.id)) {
          // Archived by this action (an archived asset can't change otherwise): nothing that is
          // still active may need it, judged on the final state of everything the action changed.
          await this.types.runArchiveGuards(asset, db, context);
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
        const type = this.types.get(assetType);

        if (type?.verifyDependents) {
          await type.verifyDependents(sources, db, context);
        } else {
          for (const source of sources) {
            await type?.verify?.(source, db);
          }
        }
      }
    },
  };

  private async assertAllowedByReferrers(
    asset: AssetRow,
    referrers: readonly { source: AssetRow; reference: StoredAssetReference }[],
    db: AppDatabase,
    context: RequestContext,
  ): Promise<void> {
    if (referrers.length === 0) {
      return;
    }

    const properties = (await this.types.get(asset.assetType)?.properties?.(asset, db)) ?? [];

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
      // Only what the actor reads is named; the rest still refuses and is counted.
      const readable = await this.readableAmong(
        context,
        referrers.map(({ source }) => source),
        db,
      );
      const shown = issues.filter((issue) => readable.has(issue.assetId));

      throw new ConflictError(`Referring content forbids that this asset ${phrases}`, {
        assetId: asset.id,
        hiddenUsages: new Set(issues.filter((issue) => !readable.has(issue.assetId)).map((issue) => issue.assetId)).size,
        usages: shown.map(({ assetId, assetType, name, path, property }) => ({
          assetId,
          assetType,
          name,
          path,
          property,
        })),
      });
    }
  }

  private async store(changed: readonly AssetRow[], db: AppDatabase): Promise<void> {
    const computed: { sourceAssetId: string; references: StoredAssetReference[] }[] = [];

    for (const asset of changed) {
      const references = await this.types.get(asset.assetType)?.references?.(asset, db);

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
}
