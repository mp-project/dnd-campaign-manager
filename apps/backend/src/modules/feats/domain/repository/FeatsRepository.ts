import { freeCodePrefix } from "#core/content/freeCode";
import { and, asc, eq, ilike, inArray, isNull, lte, ne, or, type SQL, sql } from "drizzle-orm";

import { lockForKey } from "#core/db/advisoryLock";
import { escapeLike } from "#core/db/escapeLike";
import { ascendingAfter } from "#core/db/keyset";
import type { AppDatabase } from "#core/db/pool";
import { decodeStringCursor } from "#core/http/listResponse";
import { assets, type AssetRow, shownTitle, titleContains, translatedContent } from "#src/modules/assets/index";
import { feats } from "#src/modules/feats/domain/entities/FeatsTable";
import type { FeatCategory } from "#src/modules/feats/domain/FeatDefinition";

export type FeatRow = typeof feats.$inferSelect;

/** A feat with its asset, which holds name, summary, status and rulesets. */
export type FeatWithAsset = { feat: FeatRow; asset: AssetRow };

export type FeatRecord = FeatWithAsset & { rulesetIds: readonly string[] };

export type FeatPage = { items: FeatWithAsset[]; hasMore: boolean };

export type FeatListFilter = {
  limit: number;
  cursor?: string | undefined;
  category?: readonly FeatCategory[] | undefined;
  assetId?: string | undefined;
  level?: number | undefined;
  repeatable?: boolean | undefined;
  search?: string | undefined;
  /** Which entries, as a condition on their asset (e.g. `ContentAccess.listWhere`). */
  where: SQL;
};

/** Feat rows only change through the history; reads join the asset they belong to. */
export class FeatsRepository {
  async findById(db: AppDatabase, featId: string): Promise<FeatWithAsset | null> {
    const [row] = await this.selectWithAsset(db).where(
      and(eq(feats.id, featId), isNull(feats.deletedAt)),
    );

    return row ?? null;
  }

  /**
   * With `lock: "share"` the feat rows and their assets stay locked until the transaction ends, so
   * neither the definition nor the status can change under a caller that depends on them.
   */
  async findByAssetIds(
    db: AppDatabase,
    assetIds: readonly string[],
    options: { lock?: "share" } = {},
  ): Promise<Map<string, FeatWithAsset>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const query = this.selectWithAsset(db)
      .where(and(inArray(feats.assetId, [...new Set(assetIds)]), isNull(feats.deletedAt)))
      // Sorted, so parallel callers lock rows in the same order.
      .orderBy(asc(feats.assetId));
    const rows = options.lock === "share" ? await query.for("share") : await query;

    return new Map(rows.map((row) => [row.feat.assetId, row]));
  }

  /** Other global feats with this code, with their assets; for the code check per ruleset. */
  async listSystemByCode(
    db: AppDatabase,
    input: { code: string; exceptId: string },
  ): Promise<FeatWithAsset[]> {
    return this.selectWithAsset(db).where(
      and(
        isNull(feats.deletedAt),
        isNull(feats.campaignId),
        eq(feats.code, input.code),
        ne(feats.id, input.exceptId),
      ),
    );
  }

  /** Codes of the campaign's feats that are `base` or `base-<n>`; for the next free code of a copy. */
  async listCampaignCodesLike(db: AppDatabase, input: { campaignId: string; base: string }): Promise<string[]> {
    const rows = await db
      .select({ code: feats.code })
      .from(feats)
      .where(
        and(
          isNull(feats.deletedAt),
          eq(feats.campaignId, input.campaignId),
          or(eq(feats.code, input.base), ilike(feats.code, `${escapeLike(freeCodePrefix(input.base))}%`)),
        ),
      );

    return rows.map((row) => row.code);
  }

  /** Keeps two copies from taking the same free code of a campaign at the same time. */
  async lockCampaignCode(db: AppDatabase, campaignId: string, base: string): Promise<void> {
    await lockForKey(db, `feats.campaignCode:${campaignId}:${base}`);
  }

  /** Keeps two transactions from giving global feats the same code at the same time. */
  async lockSystemCode(db: AppDatabase, code: string): Promise<void> {
    await lockForKey(db, `feats.code:${code}`);
  }

  /**
   * Serializes changes to feat prerequisites, so two actions cannot make two feats require each
   * other at the same time; each sees the other's change before checking for cycles.
   */
  async lockPrerequisiteGraph(db: AppDatabase): Promise<void> {
    await lockForKey(db, "feats.prerequisites");
  }

  async listPage(db: AppDatabase, filter: FeatListFilter): Promise<FeatPage> {
    const rows = await this.selectWithAsset(db)
      .where(
        and(
          isNull(feats.deletedAt),
          filter.where,
          filter.assetId ? eq(feats.assetId, filter.assetId) : undefined,
          filter.category?.length ? inArray(feats.category, [...filter.category]) : undefined,
          filter.level !== undefined
            ? or(isNull(feats.minimumCharacterLevel), lte(feats.minimumCharacterLevel, filter.level))
            : undefined,
          filter.repeatable === undefined
            ? undefined
            : filter.repeatable
              ? sql`${feats.repeatability} ->> 'mode' <> 'ONCE'`
              : sql`${feats.repeatability} ->> 'mode' = 'ONCE'`,
          filter.search
            ? or(
                titleContains(filter.search),
                ilike(feats.code, `%${escapeLike(filter.search)}%`),
              )
            : undefined,
          ascendingAfter(filter.cursor, decodeStringCursor, shownTitle(), feats.id),
        ),
      )
      .orderBy(asc(shownTitle()), asc(feats.id))
      .limit(filter.limit + 1);

    return { items: rows.slice(0, filter.limit), hasMore: rows.length > filter.limit };
  }

  /**
   * Asset ids that active released custom feats of the campaign grant, upgrade or offer as choice
   * options, as a select of text `id` (for `AssetsService.campaignAssetsAmong`). Read straight from
   * the stored json, so a definition that no longer parses cannot break what players see elsewhere.
   */
  releasedReferencedIdsQuery(campaignId: string): SQL {
    return sql`
      select distinct ids.id
      from ${feats}
      join ${assets} on ${assets.id} = ${feats.assetId} and ${assets.deletedAt} is null
      cross join lateral (
        select jsonb_path_query(${feats.featureGrants}, '$[*].featureAssetId') #>> '{}'
        union all
        select jsonb_path_query(${feats.featureGrants}, '$[*].targetFeatureAssetId') #>> '{}'
        union all
        select jsonb_path_query(${feats.choices}, '$[*].options[*].linkedAssetId') #>> '{}'
      ) as ids(id)
      where ${feats.deletedAt} is null
        and ${feats.campaignId} = ${campaignId}
        and ${assets.status} = 'ACTIVE'
        and ${assets.releasedToPlayers} = true
        and ids.id is not null
    `;
  }

  /** Values active released custom feats bind by hand (any content), as a select of text `id`. */
  releasedBoundIdsQuery(campaignId: string): SQL {
    return sql`
      select distinct ids.id
      from ${feats}
      join ${assets} on ${assets.id} = ${feats.assetId} and ${assets.deletedAt} is null
      cross join lateral jsonb_path_query(
        ${feats.featureGrants},
        '$[*].bindings[*] ? (@.bindingSource == "STATIC" && @.staticValue.type() == "string").staticValue'
      ) as bound(value)
      cross join lateral (select bound.value #>> '{}') as ids(id)
      where ${feats.deletedAt} is null
        and ${feats.campaignId} = ${campaignId}
        and ${assets.status} = 'ACTIVE'
        and ${assets.releasedToPlayers} = true
        -- Bound values may be free text; only ids can be assets.
        and ids.id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    `;
  }

  /**
   * What the feats among `featAssetIds` (a select of `id`) grant, upgrade, offer as options or bind,
   * as a select of text `id`, like `releasedReferencedIdsQuery`.
   */
  grantedReferencesQuery(featAssetIds: SQL): SQL {
    return sql`
      select ids.id
      from ${feats}
      cross join lateral (
        select jsonb_path_query(${feats.featureGrants}, '$[*].featureAssetId') #>> '{}'
        union all
        select jsonb_path_query(${feats.featureGrants}, '$[*].targetFeatureAssetId') #>> '{}'
        union all
        select jsonb_path_query(${feats.choices}, '$[*].options[*].linkedAssetId') #>> '{}'
        union all
        select jsonb_path_query(
          ${feats.featureGrants},
          '$[*].bindings[*] ? (@.bindingSource == "STATIC" && @.staticValue.type() == "string").staticValue'
        ) #>> '{}'
      ) as ids(id)
      where ${feats.deletedAt} is null
        and ${feats.assetId} in (${featAssetIds})
        and ids.id is not null
    `;
  }

  private selectWithAsset(db: AppDatabase) {
    return translatedContent(
      db,
      db
        .select({ feat: feats, asset: assets })
        .from(feats)
        .innerJoin(assets, and(eq(assets.id, feats.assetId), isNull(assets.deletedAt))),
    );
  }
}
