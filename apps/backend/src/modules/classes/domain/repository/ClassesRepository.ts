import { freeCodePrefix } from "#core/content/freeCode";
import { and, asc, eq, ilike, inArray, isNull, ne, or, type SQL, sql } from "drizzle-orm";

import { lockForKey } from "#core/db/advisoryLock";
import { escapeLike } from "#core/db/escapeLike";
import { ascendingAfter } from "#core/db/keyset";
import type { AppDatabase } from "#core/db/pool";
import { decodeStringCursor } from "#core/http/listResponse";
import { assets, type AssetRow, shownTitle, titleContains, translatedContent } from "#src/modules/assets/index";
import type { ClassHitDie } from "#src/modules/classes/domain/dto/BaseClassDto";
import type { CastingType } from "#src/modules/classes/domain/dto/ClassDefinitionDto";
import { classes } from "#src/modules/classes/domain/entities/ClassesTable";

export type ClassRow = typeof classes.$inferSelect;

/** A class with its asset, which holds name, summary, status and rulesets. */
export type ClassWithAsset = { characterClass: ClassRow; asset: AssetRow };

export type ClassRecord = ClassWithAsset & { rulesetIds: readonly string[] };

export type ClassPage = { items: ClassWithAsset[]; hasMore: boolean };

export type ClassListFilter = {
  limit: number;
  cursor?: string | undefined;
  hitDie?: readonly ClassHitDie[] | undefined;
  spellcastingType?: readonly CastingType[] | undefined;
  primaryAbility?: readonly string[] | undefined;
  assetId?: string | undefined;
  search?: string | undefined;
  /** Which entries, as a condition on their asset (e.g. `ContentAccess.listWhere`). */
  where: SQL;
};

/** Class rows only change through the history; reads join the asset they belong to. */
export class ClassesRepository {
  async findById(db: AppDatabase, classId: string): Promise<ClassWithAsset | null> {
    const [row] = await this.selectWithAsset(db).where(
      and(eq(classes.id, classId), isNull(classes.deletedAt)),
    );

    return row ?? null;
  }

  async findByAssetIds(
    db: AppDatabase,
    assetIds: readonly string[],
  ): Promise<Map<string, ClassWithAsset>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await this.selectWithAsset(db).where(
      and(inArray(classes.assetId, [...new Set(assetIds)]), isNull(classes.deletedAt)),
    );

    return new Map(rows.map((row) => [row.characterClass.assetId, row]));
  }

  /** Other active global classes with this code, with their assets; for the code check per ruleset. */
  async listSystemByCode(
    db: AppDatabase,
    input: { code: string; exceptId: string },
  ): Promise<ClassWithAsset[]> {
    return this.selectWithAsset(db).where(
      and(
        isNull(classes.deletedAt),
        isNull(classes.campaignId),
        eq(classes.code, input.code),
        ne(classes.id, input.exceptId),
      ),
    );
  }

  /** Keeps two transactions from giving global classes the same code at the same time. */
  async lockSystemCode(db: AppDatabase, code: string): Promise<void> {
    await lockForKey(db, `classes.code:${code}`);
  }

  /** Codes of the campaign's classes that are `base` or `base-<n>`; for the next free code of a copy. */
  async listCampaignCodesLike(db: AppDatabase, input: { campaignId: string; base: string }): Promise<string[]> {
    const rows = await db
      .select({ code: classes.code })
      .from(classes)
      .where(
        and(
          isNull(classes.deletedAt),
          eq(classes.campaignId, input.campaignId),
          or(eq(classes.code, input.base), ilike(classes.code, `${escapeLike(freeCodePrefix(input.base))}%`)),
        ),
      );

    return rows.map((row) => row.code);
  }

  /** Keeps two copies from taking the same free code of a campaign at the same time. */
  async lockCampaignCode(db: AppDatabase, campaignId: string, base: string): Promise<void> {
    await lockForKey(db, `classes.campaignCode:${campaignId}:${base}`);
  }

  /** Keeps the class row from changing until the transaction ends; other share locks still pass. */
  async lockShared(db: AppDatabase, classId: string): Promise<void> {
    await db.execute(sql`select 1 from ${classes} where ${classes.id} = ${classId} for share`);
  }

  async listPage(db: AppDatabase, filter: ClassListFilter): Promise<ClassPage> {
    const rows = await this.selectWithAsset(db)
      .where(
        and(
          isNull(classes.deletedAt),
          filter.where,
          filter.hitDie?.length ? inArray(classes.hitDie, [...filter.hitDie]) : undefined,
          filter.spellcastingType?.length
            ? sql`coalesce(${classes.spellcasting} ->> 'castingType', 'NONE') in (${sql.join(
                filter.spellcastingType.map((type) => sql`${type}`),
                sql`, `,
              )})`
            : undefined,
          filter.primaryAbility?.length
            ? sql`${classes.primaryAbilities} -> 'abilities' ?| ${sql`array[${sql.join(
                filter.primaryAbility.map((ability) => sql`${ability}`),
                sql`, `,
              )}]::text[]`}`
            : undefined,
          filter.assetId ? eq(classes.assetId, filter.assetId) : undefined,
          filter.search
            ? or(
                titleContains(filter.search),
                ilike(classes.code, `%${escapeLike(filter.search)}%`),
              )
            : undefined,
          ascendingAfter(filter.cursor, decodeStringCursor, shownTitle(), classes.id),
        ),
      )
      .orderBy(asc(shownTitle()), asc(classes.id))
      .limit(filter.limit + 1);

    return { items: rows.slice(0, filter.limit), hasMore: rows.length > filter.limit };
  }

  /**
   * Asset ids that active released custom classes of the campaign grant, upgrade or offer as choice
   * options. Read straight from the stored json, so a definition that no longer parses cannot break
   * what players see elsewhere.
   */
  /** Released content's references as a select of text `id` (for `AssetsService.campaignAssetsAmong`). */
  releasedReferencedIdsQuery(campaignId: string): SQL {
    return sql`
      select distinct ids.id
      from ${classes}
      join ${assets} on ${assets.id} = ${classes.assetId} and ${assets.deletedAt} is null
      cross join lateral (
        select jsonb_path_query(${classes.levels}, '$[*].featureGrants[*].featureAssetId') #>> '{}'
        union all
        select jsonb_path_query(${classes.levels}, '$[*].featureGrants[*].targetFeatureAssetId') #>> '{}'
        union all
        select jsonb_path_query(${classes.choices}, '$[*].options[*].linkedAssetId') #>> '{}'
      ) as ids(id)
      where ${classes.deletedAt} is null
        and ${classes.campaignId} = ${campaignId}
        and ${assets.status} = 'ACTIVE'
        and ${assets.releasedToPlayers} = true
        and ids.id is not null
    `;
  }

  /**
   * What active released custom classes bind by hand (any content) and the spell list they cast
   * from, as a select of text `id`.
   */
  releasedBoundIdsQuery(campaignId: string): SQL {
    return sql`
      select distinct ids.id
      from ${classes}
      join ${assets} on ${assets.id} = ${classes.assetId} and ${assets.deletedAt} is null
      cross join lateral (
        select jsonb_path_query(
          ${classes.levels},
          '$[*].featureGrants[*].bindings[*] ? (@.bindingSource == "STATIC" && @.staticValue.type() == "string").staticValue'
        ) #>> '{}'
        union all
        select ${classes.spellcasting} ->> 'spellListAssetId'
      ) as ids(id)
      where ${classes.deletedAt} is null
        and ${classes.campaignId} = ${campaignId}
        and ${assets.status} = 'ACTIVE'
        and ${assets.releasedToPlayers} = true
        -- Bound values may be free text; only ids can be assets.
        and ids.id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    `;
  }

  /** Custom spell lists active released classes of the campaign cast from, as a select of text `id`. */
  releasedSpellListIdsQuery(campaignId: string): SQL {
    return sql`
      select ${classes.spellcasting} ->> 'spellListAssetId'
      from ${classes}
      join ${assets} on ${assets.id} = ${classes.assetId} and ${assets.deletedAt} is null
      where ${classes.deletedAt} is null
        and ${classes.campaignId} = ${campaignId}
        and ${assets.status} = 'ACTIVE'
        and ${assets.releasedToPlayers} = true
        and ${classes.spellcasting} ->> 'spellListAssetId' is not null
    `;
  }

  private selectWithAsset(db: AppDatabase) {
    return translatedContent(
      db,
      db
        .select({ characterClass: classes, asset: assets })
        .from(classes)
        .innerJoin(assets, and(eq(assets.id, classes.assetId), isNull(assets.deletedAt))),
    );
  }
}
