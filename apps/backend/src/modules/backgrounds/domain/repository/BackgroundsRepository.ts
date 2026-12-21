import { freeCodePrefix } from "#core/content/freeCode";
import { and, asc, eq, ilike, inArray, isNull, ne, or, type SQL, sql } from "drizzle-orm";

import { lockForKey } from "#core/db/advisoryLock";
import { escapeLike } from "#core/db/escapeLike";
import { ascendingAfter } from "#core/db/keyset";
import type { AppDatabase } from "#core/db/pool";
import { decodeStringCursor } from "#core/http/listResponse";
import { assets, type AssetRow, shownTitle, titleContains, translatedContent } from "#src/modules/assets/index";
import type { AbilityRuleMode } from "#src/modules/backgrounds/domain/dto/BackgroundDefinitionDto";
import { backgrounds } from "#src/modules/backgrounds/domain/entities/BackgroundsTable";
import type { CustomizationMode } from "#src/modules/backgrounds/domain/BackgroundDefinition";

export type BackgroundRow = typeof backgrounds.$inferSelect;

/** A background with its asset, which holds name, summary, status and rulesets. */
export type BackgroundWithAsset = { background: BackgroundRow; asset: AssetRow };

export type BackgroundRecord = BackgroundWithAsset & { rulesetIds: readonly string[] };

export type BackgroundPage = { items: BackgroundWithAsset[]; hasMore: boolean };

export type BackgroundListFilter = {
  limit: number;
  cursor?: string | undefined;
  customizationMode?: CustomizationMode | undefined;
  abilityMode?: AbilityRuleMode | undefined;
  ability?: readonly string[] | undefined;
  assetId?: string | undefined;
  search?: string | undefined;
  /** Which entries, as a condition on their asset (e.g. `ContentAccess.listWhere`). */
  where: SQL;
};

/** Background rows only change through the history; reads join the asset they belong to. */
export class BackgroundsRepository {
  async findById(db: AppDatabase, backgroundId: string): Promise<BackgroundWithAsset | null> {
    const [row] = await this.selectWithAsset(db).where(
      and(eq(backgrounds.id, backgroundId), isNull(backgrounds.deletedAt)),
    );

    return row ?? null;
  }

  async findByAssetIds(
    db: AppDatabase,
    assetIds: readonly string[],
  ): Promise<Map<string, BackgroundWithAsset>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await this.selectWithAsset(db).where(
      and(inArray(backgrounds.assetId, [...new Set(assetIds)]), isNull(backgrounds.deletedAt)),
    );

    return new Map(rows.map((row) => [row.background.assetId, row]));
  }

  /** Other global backgrounds with this code, with their assets; for the code check per ruleset. */
  async listSystemByCode(
    db: AppDatabase,
    input: { code: string; exceptId: string },
  ): Promise<BackgroundWithAsset[]> {
    return this.selectWithAsset(db).where(
      and(
        isNull(backgrounds.deletedAt),
        isNull(backgrounds.campaignId),
        eq(backgrounds.code, input.code),
        ne(backgrounds.id, input.exceptId),
      ),
    );
  }

  /** Codes of the campaign's backgrounds that are `base` or `base-<n>`; for the next free code of a copy. */
  async listCampaignCodesLike(db: AppDatabase, input: { campaignId: string; base: string }): Promise<string[]> {
    const rows = await db
      .select({ code: backgrounds.code })
      .from(backgrounds)
      .where(
        and(
          isNull(backgrounds.deletedAt),
          eq(backgrounds.campaignId, input.campaignId),
          or(eq(backgrounds.code, input.base), ilike(backgrounds.code, `${escapeLike(freeCodePrefix(input.base))}%`)),
        ),
      );

    return rows.map((row) => row.code);
  }

  /** Keeps two copies from taking the same free code of a campaign at the same time. */
  async lockCampaignCode(db: AppDatabase, campaignId: string, base: string): Promise<void> {
    await lockForKey(db, `backgrounds.campaignCode:${campaignId}:${base}`);
  }

  /** Keeps two transactions from giving global backgrounds the same code at the same time. */
  async lockSystemCode(db: AppDatabase, code: string): Promise<void> {
    await lockForKey(db, `backgrounds.code:${code}`);
  }

  async listPage(db: AppDatabase, filter: BackgroundListFilter): Promise<BackgroundPage> {
    const rows = await this.selectWithAsset(db)
      .where(
        and(
          isNull(backgrounds.deletedAt),
          filter.where,
          filter.customizationMode ? eq(backgrounds.customizationMode, filter.customizationMode) : undefined,
          filter.abilityMode ? sql`${backgrounds.abilityRule} ->> 'mode' = ${filter.abilityMode}` : undefined,
          filter.assetId ? eq(backgrounds.assetId, filter.assetId) : undefined,
          filter.ability?.length
            ? sql`(${backgrounds.abilityRule} -> 'allowedAbilities' ?| ${sql.param([...filter.ability])}::text[]
                or exists (
                  select 1 from jsonb_array_elements(
                    case when jsonb_typeof(${backgrounds.abilityRule} -> 'increases') = 'array'
                      then ${backgrounds.abilityRule} -> 'increases' else '[]'::jsonb end
                  ) as increase(value)
                  where increase.value ->> 'ability' = any(${sql.param([...filter.ability])}::text[])))`
            : undefined,
          filter.search
            ? or(
                titleContains(filter.search),
                ilike(backgrounds.code, `%${escapeLike(filter.search)}%`),
              )
            : undefined,
          ascendingAfter(filter.cursor, decodeStringCursor, shownTitle(), backgrounds.id),
        ),
      )
      .orderBy(asc(shownTitle()), asc(backgrounds.id))
      .limit(filter.limit + 1);

    return { items: rows.slice(0, filter.limit), hasMore: rows.length > filter.limit };
  }

  /**
   * Asset ids that active released custom backgrounds of the campaign grant or offer: features,
   * feats, tool and equipment items. Read straight from the stored json, so a definition that no
   * longer parses cannot break what players see elsewhere.
   */
  /** Released content's references as a select of text `id` (for `AssetsService.campaignAssetsAmong`). */
  releasedReferencedIdsQuery(campaignId: string): SQL {
    return sql`
      select distinct ids.id
      from ${backgrounds}
      join ${assets} on ${assets.id} = ${backgrounds.assetId} and ${assets.deletedAt} is null
      cross join lateral (
        select jsonb_path_query(${backgrounds.featureGrants}, '$[*].featureAssetId') #>> '{}'
        union all
        select jsonb_path_query(${backgrounds.featureGrants}, '$[*].targetFeatureAssetId') #>> '{}'
        union all
        select jsonb_path_query(
          ${backgrounds.featureGrants},
          '$[*].bindings[*] ? (@.bindingSource == "STATIC" && @.staticValue.type() == "string").staticValue'
        ) #>> '{}'
        union all
        select jsonb_path_query(${backgrounds.featGrants}, '$[*].featAssetId') #>> '{}'
        union all
        select jsonb_path_query(${backgrounds.featGrants}, '$[*].optionFilter.featAssetIds[*]') #>> '{}'
        union all
        select jsonb_path_query(${backgrounds.proficiencyGrants}, '$[*].options[*].assetId') #>> '{}'
        union all
        select jsonb_path_query(${backgrounds.equipmentOptions}, '$[*].entries[*].itemAssetId') #>> '{}'
        union all
        select jsonb_path_query(${backgrounds.equipmentOptions}, '$[*].entries[*].choiceFilter.itemAssetIds[*]') #>> '{}'
      ) as ids(id)
      where ${backgrounds.deletedAt} is null
        and ${backgrounds.campaignId} = ${campaignId}
        and ${assets.status} = 'ACTIVE'
        and ${assets.releasedToPlayers} = true
        and ids.id is not null
        -- Bound values may be free text; only ids can be assets.
        and ids.id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    `;
  }

  private selectWithAsset(db: AppDatabase) {
    return translatedContent(
      db,
      db
        .select({ background: backgrounds, asset: assets })
        .from(backgrounds)
        .innerJoin(assets, and(eq(assets.id, backgrounds.assetId), isNull(assets.deletedAt))),
    );
  }
}
