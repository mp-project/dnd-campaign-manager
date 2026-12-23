import {
  and,
  asc,
  eq,
  exists,
  getTableColumns,
  gt,
  inArray,
  isNotNull,
  isNull,
  ne,
  notExists,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { union } from "drizzle-orm/pg-core";

import type { ContentLanguage } from "#core/content/language";
import type { AppDatabase } from "#core/db/pool";
import { systemRuntimeState } from "#core/db/schemas/runtimeState.table";
import { decodeStringCursor } from "#core/http/listResponse";
import {
  assetFamilies,
  assetReferences,
  assetRulesets,
  assets,
  assetTranslations,
} from "#src/modules/assets/domain/entities/AssetsTable";
import { shownTitle, titleContains, translatedContent } from "#src/modules/assets/domain/repository/translatedContent";
import type {
  AssetType,
} from "#src/modules/assets/domain/dto/BaseAssetDto";

/** `UUID_PATTERN` for a Postgres regular expression (`~*`). */
const UUID_SQL_PATTERN = "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$";

export type AssetRow = typeof assets.$inferSelect;
type AssetFamilyRow = typeof assetFamilies.$inferSelect;

export type AssetRecord = {
  asset: AssetRow;
  rulesetIds: string[];
};

export type AssetPage = {
  items: AssetRecord[];
  hasMore: boolean;
};

type PageInput = {
  limit: number;
  cursor?: string | undefined;
  search?: string | undefined;
};

type AssetListFilter = PageInput & {
  assetType?: AssetType | undefined;
  /** Which assets, e.g. `ContentAccess.listWhere`. */
  where: SQL;
};

/** Active global assets of a type, for the catalog outside a campaign. */
type AssetCatalogFilter = PageInput & {
  assetType: AssetType;
  rulesetId: string | null;
};

const REFERENCE_INDEX_STATE_KEY = "content.reference_index";

/** One row of `asset_references`. */
export type StoredAssetReference = {
  targetAssetId: string;
  path: string;
  kind: string;
  forbids: readonly string[];
  dependent: boolean;
};

export class AssetsRepository {
  /** Content (archived too) that names a ruleset as one it fits. */
  async countByRuleset(db: AppDatabase, rulesetId: string): Promise<number> {
    const [row] = await db
      .select({ count: sql<number>`count(distinct ${assetRulesets.assetId})::int` })
      .from(assetRulesets)
      .innerJoin(assets, eq(assets.id, assetRulesets.assetId))
      .where(and(eq(assetRulesets.rulesetId, rulesetId), isNull(assetRulesets.deletedAt), isNull(assets.deletedAt)));

    return row?.count ?? 0;
  }

  async findById(db: AppDatabase, assetId: string): Promise<AssetRow | null> {
    const [row] = await translatedContent(
      db,
      db
        .select()
        .from(assets)
        .where(and(eq(assets.id, assetId), isNull(assets.deletedAt)))
        .limit(1),
    );

    return row ?? null;
  }

  /** The languages of the assets of a condition: their original ones and those they are translated into. */
  async listLanguages(db: AppDatabase, where: SQL): Promise<ContentLanguage[]> {
    const readable = and(where, isNull(assets.deletedAt));
    const rows = await union(
      db.select({ language: assets.language }).from(assets).where(and(readable, isNotNull(assets.language))),
      db
        .select({ language: assetTranslations.language })
        .from(assetTranslations)
        .innerJoin(assets, eq(assets.id, assetTranslations.assetId))
        .where(and(readable, isNull(assetTranslations.deletedAt))),
    );

    return rows.flatMap(({ language }) => (language ? [language] : [])).sort();
  }

  async findByIds(db: AppDatabase, assetIds: readonly string[]): Promise<AssetRow[]> {
    if (assetIds.length === 0) {
      return [];
    }

    return translatedContent(
      db,
      db
        .select()
        .from(assets)
        .where(and(inArray(assets.id, [...assetIds]), isNull(assets.deletedAt))),
    );
  }

  /**
   * Global content of these types with one of the family codes or slugs that fits the ruleset (named
   * by it, or by no ruleset at all): how an import finds the global content another campaign named.
   */
  async listSystemFitting(
    db: AppDatabase,
    rulesetId: string,
    assetTypes: readonly string[],
    keys: { families: readonly string[]; slugs: readonly string[] },
  ): Promise<{ id: string; assetType: string; slug: string; family: string | null }[]> {
    if (assetTypes.length === 0 || (keys.families.length === 0 && keys.slugs.length === 0)) {
      return [];
    }
    const anyRuleset = db
      .select({ id: assetRulesets.id })
      .from(assetRulesets)
      .where(and(eq(assetRulesets.assetId, assets.id), isNull(assetRulesets.deletedAt)));
    const thisRuleset = db
      .select({ id: assetRulesets.id })
      .from(assetRulesets)
      .where(and(eq(assetRulesets.assetId, assets.id), eq(assetRulesets.rulesetId, rulesetId), isNull(assetRulesets.deletedAt)));

    return db
      .select({ id: assets.id, assetType: assets.assetType, slug: assets.slug, family: assetFamilies.code })
      .from(assets)
      .leftJoin(assetFamilies, eq(assetFamilies.id, assets.assetFamilyId))
      .where(
        and(
          eq(assets.scope, "SYSTEM"),
          isNull(assets.deletedAt),
          inArray(assets.assetType, [...assetTypes] as AssetRow["assetType"][]),
          or(
            keys.families.length > 0 ? inArray(assetFamilies.code, [...keys.families]) : undefined,
            keys.slugs.length > 0 ? inArray(assets.slug, [...keys.slugs]) : undefined,
          ),
          or(exists(thisRuleset), notExists(anyRuleset)),
        ),
      )
      .orderBy(asc(assets.createdAt), asc(assets.id));
  }

  /** The campaign's assets of these types whose title matches one of the names regardless of case. */
  /** Ids of active global content of these types that fits the ruleset, oldest first. */
  async listActiveSystemIds(db: AppDatabase, rulesetId: string, assetTypes: readonly string[]): Promise<string[]> {
    if (assetTypes.length === 0) return [];
    const rows = await db
      .select({ id: assets.id })
      .from(assets)
      .where(
        and(
          eq(assets.scope, "SYSTEM"),
          isNull(assets.deletedAt),
          eq(assets.status, "ACTIVE"),
          inArray(assets.assetType, [...assetTypes] as AssetType[]),
          this.compatibleWith(db, rulesetId),
        ),
      )
      .orderBy(asc(assets.createdAt), asc(assets.id));

    return rows.map((row) => row.id);
  }

  /** Active content of these kinds in one campaign, oldest first. */
  async listActiveCampaignIds(db: AppDatabase, campaignId: string, assetTypes: readonly string[]): Promise<string[]> {
    if (assetTypes.length === 0) return [];
    const rows = await db
      .select({ id: assets.id })
      .from(assets)
      .where(
        and(
          eq(assets.campaignId, campaignId),
          isNull(assets.deletedAt),
          eq(assets.status, "ACTIVE"),
          inArray(assets.assetType, [...assetTypes] as AssetType[]),
        ),
      )
      .orderBy(asc(assets.createdAt), asc(assets.id));

    return rows.map((row) => row.id);
  }

  async listByTitles(
    db: AppDatabase,
    campaignId: string,
    assetTypes: readonly string[],
    names: readonly string[],
  ): Promise<AssetRow[]> {
    if (assetTypes.length === 0 || names.length === 0) {
      return [];
    }

    return db
      .select()
      .from(assets)
      .where(
        and(
          eq(assets.campaignId, campaignId),
          inArray(assets.assetType, [...assetTypes] as AssetRow["assetType"][]),
          inArray(sql`lower(${assets.title})`, [...new Set(names.map((name) => name.toLowerCase()))]),
          isNull(assets.deletedAt),
        ),
      )
      .orderBy(asc(assets.createdAt), asc(assets.id));
  }

  /** Sorted, so parallel callers lock rows in the same order. */
  /** Existing assets among the ids, locked for update in id order (the order every action uses). */
  async findByIdsForUpdate(db: AppDatabase, assetIds: readonly string[]): Promise<AssetRow[]> {
    if (assetIds.length === 0) {
      return [];
    }

    return db
      .select()
      .from(assets)
      .where(and(inArray(assets.id, [...assetIds]), isNull(assets.deletedAt)))
      .orderBy(asc(assets.id))
      .for("update");
  }

  async lockShared(db: AppDatabase, assetIds: readonly string[]): Promise<void> {
    await db
      .select({ id: assets.id })
      .from(assets)
      .where(inArray(assets.id, [...assetIds]))
      .orderBy(asc(assets.id))
      .for("share");
  }

  async findFamilyById(db: AppDatabase, familyId: string): Promise<AssetFamilyRow | null> {
    const [row] = await db
      .select()
      .from(assetFamilies)
      .where(and(eq(assetFamilies.id, familyId), isNull(assetFamilies.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  async listRulesetIds(
    db: AppDatabase,
    assetIds: readonly string[],
  ): Promise<Map<string, string[]>> {
    const result = new Map<string, string[]>();

    if (assetIds.length === 0) {
      return result;
    }

    const rows = await db
      .select({ assetId: assetRulesets.assetId, rulesetId: assetRulesets.rulesetId })
      .from(assetRulesets)
      .where(and(inArray(assetRulesets.assetId, [...assetIds]), isNull(assetRulesets.deletedAt)))
      .orderBy(asc(assetRulesets.createdAt), asc(assetRulesets.rulesetId));

    for (const row of rows) {
      const list = result.get(row.assetId) ?? [];
      list.push(row.rulesetId);
      result.set(row.assetId, list);
    }

    return result;
  }

  /**
   * Makes the active ruleset links of an asset match `rulesetIds`
   * (soft-deletes removed links, inserts missing ones).
   */
  async updateRulesets(
    db: AppDatabase,
    params: { assetId: string; actorId: string; rulesetIds: readonly string[] },
  ): Promise<void> {
    const keep = [...new Set(params.rulesetIds)];
    const now = new Date();

    await db
      .update(assetRulesets)
      .set({ deletedAt: now, updatedAt: now, updatedBy: params.actorId })
      .where(
        and(
          eq(assetRulesets.assetId, params.assetId),
          isNull(assetRulesets.deletedAt),
          keep.length > 0 ? notInArray(assetRulesets.rulesetId, keep) : undefined,
        ),
      );

    if (keep.length === 0) {
      return;
    }

    const existing = await db
      .select({ rulesetId: assetRulesets.rulesetId })
      .from(assetRulesets)
      .where(and(eq(assetRulesets.assetId, params.assetId), isNull(assetRulesets.deletedAt)));
    const existingIds = new Set(existing.map((row) => row.rulesetId));
    const missing = keep.filter((rulesetId) => !existingIds.has(rulesetId));

    if (missing.length === 0) {
      return;
    }

    await db.insert(assetRulesets).values(
      missing.map((rulesetId) => ({
        assetId: params.assetId,
        rulesetId,
        createdBy: params.actorId,
        updatedBy: params.actorId,
      })),
    );
  }

  async listPage(db: AppDatabase, filter: AssetListFilter): Promise<AssetPage> {
    const where: (SQL | undefined)[] = [
      isNull(assets.deletedAt),
      filter.where,
      filter.assetType ? eq(assets.assetType, filter.assetType) : undefined,
      ...this.buildPageWhere(filter),
    ];

    return this.loadPage(db, where, filter.limit);
  }

  async count(db: AppDatabase, filter: Omit<AssetListFilter, "cursor" | "limit">): Promise<number> {
    const [row] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(assets)
      .where(
        and(
          isNull(assets.deletedAt),
          filter.where,
          filter.assetType ? eq(assets.assetType, filter.assetType) : undefined,
          filter.search ? titleContains(filter.search) : undefined,
        ),
      );

    return row?.total ?? 0;
  }

  /**
   * Lists selectable definitions: active system assets plus (optionally) assets of one campaign,
   * both restricted to definitions compatible with `rulesetId` when given.
   */
  async listCatalog(db: AppDatabase, filter: AssetCatalogFilter): Promise<AssetPage> {
    const where: (SQL | undefined)[] = [
      isNull(assets.deletedAt),
      eq(assets.assetType, filter.assetType),
      eq(assets.scope, "SYSTEM"),
      eq(assets.status, "ACTIVE"),
      filter.rulesetId ? this.compatibleWith(db, filter.rulesetId) : undefined,
      ...this.buildPageWhere(filter),
    ];

    return this.loadPage(db, where, filter.limit);
  }

  /**
   * Lists non-archived variants of a family that are compatible with the ruleset,
   * restricted (explicitly mapped) variants first.
   */
  async listFamilyVariants(
    db: AppDatabase,
    params: { assetFamilyId: string; rulesetId: string; campaignId: string | null },
  ): Promise<AssetRow[]> {
    return translatedContent(
      db,
      db
        .select()
        .from(assets)
        .where(
          and(
            isNull(assets.deletedAt),
            eq(assets.assetFamilyId, params.assetFamilyId),
            sql`${assets.status} <> 'ARCHIVED'`,
            params.campaignId
              ? or(eq(assets.scope, "SYSTEM"), eq(assets.campaignId, params.campaignId))
              : eq(assets.scope, "SYSTEM"),
            this.compatibleWith(db, params.rulesetId),
          ),
        )
        .orderBy(
          sql`case when ${assets.rulesetPolicy} = 'RESTRICTED' then 0 else 1 end`,
          sql`case when ${assets.scope} = 'CAMPAIGN' then 0 else 1 end`,
          asc(assets.createdAt),
        ),
    );
  }

  /**
   * Active custom assets released to the players of the campaign by their own release, as a select
   * of `id`; types whose release follows other content (`releasedWith`) are left to their rule.
   */
  releasedIdsQuery(campaignId: string, exceptTypes: readonly AssetType[] = []): SQL {
    const except =
      exceptTypes.length === 0
        ? sql``
        : sql` and ${assets.assetType} not in (${sql.join(
            exceptTypes.map((type) => sql`${type}`),
            sql`, `,
          )})`;
    return sql`select ${assets.id} as id from ${assets}
      where ${assets.campaignId} = ${campaignId}
        and ${assets.releasedToPlayers} = true
        and ${assets.status} = 'ACTIVE'
        and ${assets.deletedAt} is null${except}`;
  }

  /**
   * The campaign's assets among ids read from stored JSON, as a select of `id`. The ids stay text
   * until they look like one, so free text or a damaged definition matches nothing instead of
   * failing the cast (and with it every read of the campaign).
   */
  campaignAssetsAmongQuery(
    ids: SQL,
    filter: { campaignId: string; types?: readonly AssetType[] | undefined },
  ): SQL {
    const types =
      filter.types === undefined
        ? sql``
        : sql` and ${assets.assetType} in (${sql.join(
            filter.types.map((type) => sql`${type}`),
            sql`, `,
          )})`;

    return sql`select ${assets.id} as id from ${assets}
      where ${assets.campaignId} = ${filter.campaignId}
        and ${assets.deletedAt} is null${types}
        and ${assets.id} in (
          select case when listed.id ~* ${UUID_SQL_PATTERN} then listed.id::uuid end
          from (${ids}) as listed(id)
        )`;
  }

  /**
   * The campaign's assets (of the given types) the sources refer to in the reference index, as a
   * select of `id`; `sources` is a select of one column `id`.
   */
  referencedAssetIdsQuery(
    sources: SQL,
    filter: { campaignId: string; types?: readonly AssetType[] | undefined },
  ): SQL {
    const types =
      filter.types === undefined
        ? sql``
        : sql` and ${assets.assetType} in (${sql.join(
            filter.types.map((type) => sql`${type}`),
            sql`, `,
          )})`;

    return sql`select ${assets.id} as id from ${assets}
      where ${assets.campaignId} = ${filter.campaignId}
        and ${assets.deletedAt} is null${types}
        and ${assets.id} in (
          select ${assetReferences.targetAssetId} from ${assetReferences}
          where ${assetReferences.sourceAssetId} in (select sources.id from (${sources}) as sources(id))
        )`;
  }

  /**
   * Runs the parts of a viewer's access in one query: each part is a select of one column `id`,
   * `visible` what a player may read, `hidden` what is private to somebody else.
   */
  async listVisibility(
    db: AppDatabase,
    parts: { visible: readonly SQL[]; hidden: readonly SQL[]; own?: readonly SQL[]; unlisted?: readonly SQL[] },
  ): Promise<{ visibleIds: string[]; hiddenIds: string[]; ownIds: string[]; unlistedIds: string[] }> {
    const tagged = [
      ...(parts.unlisted ?? []).map((part) => sql`select 'unlisted' as kind, part.id::text as id from (${part}) as part(id)`),
      ...parts.visible.map((part) => sql`select 'visible' as kind, part.id::text as id from (${part}) as part(id)`),
      ...parts.hidden.map((part) => sql`select 'hidden' as kind, part.id::text as id from (${part}) as part(id)`),
      ...(parts.own ?? []).map((part) => sql`select 'own' as kind, part.id::text as id from (${part}) as part(id)`),
    ];

    if (tagged.length === 0) {
      return { visibleIds: [], hiddenIds: [], ownIds: [], unlistedIds: [] };
    }

    const rows = await db.execute<{ kind: "visible" | "hidden" | "own" | "unlisted"; id: string }>(
      sql`select distinct kind, id from (${sql.join(tagged, sql` union all `)}) as access`,
    );

    return {
      visibleIds: rows.rows.filter((row) => row.kind === "visible").map((row) => row.id),
      hiddenIds: rows.rows.filter((row) => row.kind === "hidden").map((row) => row.id),
      ownIds: rows.rows.filter((row) => row.kind === "own").map((row) => row.id),
      unlistedIds: rows.rows.filter((row) => row.kind === "unlisted").map((row) => row.id),
    };
  }

  /**
   * Adds what the stored content of each asset refers to, in the order the module reported it,
   * in one statement.
   */
  async createReferences(
    db: AppDatabase,
    entries: readonly { sourceAssetId: string; references: readonly StoredAssetReference[] }[],
  ): Promise<void> {
    const values = entries.flatMap(({ sourceAssetId, references }) =>
      references.map((reference, position) => ({
        sourceAssetId,
        position,
        targetAssetId: reference.targetAssetId,
        path: reference.path,
        kind: reference.kind,
        forbids: [...reference.forbids],
        dependent: reference.dependent,
      })),
    );

    if (values.length > 0) {
      await db.insert(assetReferences).values(values);
    }
  }

  /** The stored references of each source, in the order the module reported them. */
  async listReferencesOf(
    db: AppDatabase,
    sourceAssetIds: readonly string[],
  ): Promise<Map<string, StoredAssetReference[]>> {
    const bySource = new Map<string, StoredAssetReference[]>();

    if (sourceAssetIds.length === 0) {
      return bySource;
    }

    const rows = await db
      .select()
      .from(assetReferences)
      .where(inArray(assetReferences.sourceAssetId, [...sourceAssetIds]))
      .orderBy(asc(assetReferences.sourceAssetId), asc(assetReferences.position));

    for (const row of rows) {
      bySource.set(row.sourceAssetId, [
        ...(bySource.get(row.sourceAssetId) ?? []),
        {
          targetAssetId: row.targetAssetId,
          path: row.path,
          kind: row.kind,
          forbids: row.forbids,
          dependent: row.dependent,
        },
      ]);
    }

    return bySource;
  }

  async deleteReferences(db: AppDatabase, sourceAssetIds: readonly string[]): Promise<void> {
    if (sourceAssetIds.length > 0) {
      await db
        .delete(assetReferences)
        .where(inArray(assetReferences.sourceAssetId, [...sourceAssetIds]));
    }
  }

  /**
   * Existing assets whose stored content refers to the target, with how; ordered by source. With
   * `campaignId` only global ones and those of that campaign.
   */
  async listReferencing(
    db: AppDatabase,
    targetAssetId: string,
    filter: { campaignId?: string | undefined } = {},
  ): Promise<{ source: AssetRow; reference: StoredAssetReference }[]> {
    return (await this.listReferencingMany(db, [targetAssetId], filter)).get(targetAssetId) ?? [];
  }

  /** `listReferencing` for several targets in one query, by target. */
  async listReferencingMany(
    db: AppDatabase,
    targetAssetIds: readonly string[],
    filter: { campaignId?: string | undefined } = {},
  ): Promise<Map<string, { source: AssetRow; reference: StoredAssetReference }[]>> {
    const byTarget = new Map<string, { source: AssetRow; reference: StoredAssetReference }[]>();

    if (targetAssetIds.length === 0) {
      return byTarget;
    }

    const rows = await translatedContent(
      db,
      db
        .select({ source: assets, reference: assetReferences })
        .from(assetReferences)
        .innerJoin(
          assets,
          and(eq(assets.id, assetReferences.sourceAssetId), isNull(assets.deletedAt)),
        )
        .where(
          and(
            inArray(assetReferences.targetAssetId, [...targetAssetIds]),
            filter.campaignId
              ? or(isNull(assets.campaignId), eq(assets.campaignId, filter.campaignId))
              : undefined,
          ),
        )
        .orderBy(asc(shownTitle()), asc(assets.id), asc(assetReferences.position)),
    );

    for (const { source, reference } of rows) {
      byTarget.set(reference.targetAssetId, [
        ...(byTarget.get(reference.targetAssetId) ?? []),
        { source, reference },
      ]);
    }

    return byTarget;
  }

  /**
   * Existing non-archived assets whose stored content depends on one of the targets (references
   * marked `dependent`), each once.
   */
  async listDependentSources(
    db: AppDatabase,
    targetAssetIds: readonly string[],
  ): Promise<AssetRow[]> {
    if (targetAssetIds.length === 0) {
      return [];
    }

    return db
      .selectDistinct({ ...getTableColumns(assets) })
      .from(assetReferences)
      .innerJoin(assets, eq(assets.id, assetReferences.sourceAssetId))
      .where(
        and(
          inArray(assetReferences.targetAssetId, [...targetAssetIds]),
          eq(assetReferences.dependent, true),
          isNull(assets.deletedAt),
          ne(assets.status, "ARCHIVED"),
        ),
      )
      .orderBy(asc(assets.id));
  }

  /** What non-archived content of these types in the campaign refers to: pairs of ids only. */
  async listUses(
    db: AppDatabase,
    campaignId: string,
    sourceTypes: readonly AssetType[],
  ): Promise<{ sourceAssetId: string; targetAssetId: string }[]> {
    if (sourceTypes.length === 0) {
      return [];
    }

    return db
      .selectDistinct({
        sourceAssetId: assetReferences.sourceAssetId,
        targetAssetId: assetReferences.targetAssetId,
      })
      .from(assetReferences)
      .innerJoin(assets, eq(assets.id, assetReferences.sourceAssetId))
      .where(
        and(
          isNull(assets.deletedAt),
          eq(assets.campaignId, campaignId),
          inArray(assets.assetType, [...sourceTypes]),
          sql`${assets.status} <> 'ARCHIVED'`,
        ),
      );
  }

  async findReferenceIndexVersion(db: AppDatabase): Promise<number | null> {
    const [row] = await db
      .select({ value: systemRuntimeState.value })
      .from(systemRuntimeState)
      .where(
        and(
          eq(systemRuntimeState.stateKey, REFERENCE_INDEX_STATE_KEY),
          isNull(systemRuntimeState.deletedAt),
        ),
      );
    const version = (row?.value as { version?: unknown } | undefined)?.version;

    return typeof version === "number" ? version : null;
  }

  async updateReferenceIndexVersion(db: AppDatabase, version: number): Promise<void> {
    const updated = await db
      .update(systemRuntimeState)
      .set({ value: { version }, updatedAt: new Date() })
      .where(
        and(
          eq(systemRuntimeState.stateKey, REFERENCE_INDEX_STATE_KEY),
          isNull(systemRuntimeState.deletedAt),
        ),
      )
      .returning({ id: systemRuntimeState.id });

    if (updated.length === 0) {
      await db.insert(systemRuntimeState).values({ stateKey: REFERENCE_INDEX_STATE_KEY, value: { version } });
    }
  }

  /**
   * Assets of these types, archived ones included, for rebuilding the references: one page in id
   * order after `after`.
   */
  async listIdsOfTypes(
    db: AppDatabase,
    assetTypes: readonly AssetType[],
    page: { after: string | null; limit: number },
  ): Promise<string[]> {
    if (assetTypes.length === 0) {
      return [];
    }

    const rows = await db
      .select({ id: assets.id })
      .from(assets)
      .where(
        and(
          isNull(assets.deletedAt),
          inArray(assets.assetType, [...assetTypes]),
          page.after === null ? undefined : gt(assets.id, page.after),
        ),
      )
      .orderBy(asc(assets.id))
      .limit(page.limit);

    return rows.map((row) => row.id);
  }

  /** Condition on `assets`: neutral, or restricted to a set that contains the ruleset. */
  compatibleWith(db: AppDatabase, rulesetId: string): SQL {
    return or(
      eq(assets.rulesetPolicy, "NEUTRAL"),
      exists(
        db
          .select({ one: sql`1` })
          .from(assetRulesets)
          .where(
            and(
              eq(assetRulesets.assetId, assets.id),
              eq(assetRulesets.rulesetId, rulesetId),
              isNull(assetRulesets.deletedAt),
            ),
          ),
      ),
    ) as SQL;
  }

  private buildPageWhere(input: PageInput): (SQL | undefined)[] {
    const where: (SQL | undefined)[] = [];

    if (input.search) {
      where.push(titleContains(input.search));
    }

    if (input.cursor) {
      const cursor = decodeStringCursor(input.cursor);
      const shown = shownTitle();

      where.push(or(gt(shown, cursor.value), and(eq(shown, cursor.value), gt(assets.id, cursor.id))));
    }

    return where;
  }

  private async loadPage(
    db: AppDatabase,
    where: (SQL | undefined)[],
    limit: number,
  ): Promise<AssetPage> {
    const rows = await translatedContent(
      db,
      db
        .select()
        .from(assets)
        .where(and(...where))
        .orderBy(asc(shownTitle()), asc(assets.id))
        .limit(limit + 1),
    );

    const pageRows = rows.slice(0, limit);
    const rulesetIdsByAsset = await this.listRulesetIds(
      db,
      pageRows.map((row) => row.id),
    );

    return {
      items: pageRows.map((asset) => ({
        asset,
        rulesetIds: rulesetIdsByAsset.get(asset.id) ?? [],
      })),
      hasMore: rows.length > limit,
    };
  }
}
