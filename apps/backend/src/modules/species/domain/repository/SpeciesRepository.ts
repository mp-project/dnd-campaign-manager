import { freeCodePrefix } from "#core/content/freeCode";
import { and, type AnyColumn, asc, eq, ilike, inArray, isNull, ne, or, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { lockForKey } from "#core/db/advisoryLock";
import { escapeLike } from "#core/db/escapeLike";
import { ascendingAfter } from "#core/db/keyset";
import type { AppDatabase } from "#core/db/pool";
import { decodeStringCursor } from "#core/http/listResponse";
import { assets, type AssetRow, shownTitle, titleContains, translatedContent } from "#src/modules/assets/index";
import type { CreatureType } from "#src/modules/species/domain/dto/BaseSpeciesDto";
import type { SpeciesSize } from "#src/modules/species/domain/dto/SpeciesDefinitionDto";
import { species, speciesVariants } from "#src/modules/species/domain/entities/SpeciesTable";

export type SpeciesRow = typeof species.$inferSelect;
export type SpeciesVariantRow = typeof speciesVariants.$inferSelect;

/** A species with its asset, which holds name, summary, status and rulesets. */
export type SpeciesWithAsset = { species: SpeciesRow; asset: AssetRow };
export type SpeciesRecord = SpeciesWithAsset & { rulesetIds: readonly string[] };

/** A variant with its asset and the asset of its species. */
export type SpeciesVariantWithAsset = {
  variant: SpeciesVariantRow;
  asset: AssetRow;
  speciesAssetId: string;
};
export type SpeciesVariantRecord = SpeciesVariantWithAsset & { rulesetIds: readonly string[] };

export type SpeciesPage = { items: SpeciesWithAsset[]; hasMore: boolean };

export type SpeciesListFilter = {
  limit: number;
  cursor?: string | undefined;
  creatureType?: readonly CreatureType[] | undefined;
  size?: readonly SpeciesSize[] | undefined;
  assetId?: string | undefined;
  /** The species a variant of this asset belongs to. */
  variantAssetId?: string | undefined;
  search?: string | undefined;
  /** Which entries, as a condition on their asset (e.g. `ContentAccess.listWhere`). */
  where: SQL;
};

/** Species and variant rows only change through the history; reads join their assets. */
export class SpeciesRepository {
  // ---------------------------------------------------------------------------
  // Species
  // ---------------------------------------------------------------------------

  async findById(db: AppDatabase, speciesId: string): Promise<SpeciesWithAsset | null> {
    const [row] = await this.selectWithAsset(db).where(
      and(eq(species.id, speciesId), isNull(species.deletedAt)),
    );

    return row ?? null;
  }

  async findByAssetIds(
    db: AppDatabase,
    assetIds: readonly string[],
  ): Promise<Map<string, SpeciesWithAsset>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await this.selectWithAsset(db).where(
      and(inArray(species.assetId, [...new Set(assetIds)]), isNull(species.deletedAt)),
    );

    return new Map(rows.map((row) => [row.species.assetId, row]));
  }

  /** Other global species with this code, with their assets; for the code check per ruleset. */
  async listSystemByCode(
    db: AppDatabase,
    input: { code: string; exceptId: string },
  ): Promise<SpeciesWithAsset[]> {
    return this.selectWithAsset(db).where(
      and(
        isNull(species.deletedAt),
        isNull(species.campaignId),
        eq(species.code, input.code),
        ne(species.id, input.exceptId),
      ),
    );
  }

  /**
   * Locks the species row until the transaction ends. Writes of the species and of its variants
   * take it before they check each other, so a species change and a variant change of the same
   * species run one after the other (groups, keys and targets stay consistent). Read the species
   * and its variants again after taking it.
   */
  async lockSpecies(db: AppDatabase, speciesId: string): Promise<void> {
    await db.select({ id: species.id }).from(species).where(eq(species.id, speciesId)).for("update");
  }

  /** Codes of the campaign's species that are `base` or `base-<n>`; for the next free code of a copy. */
  async listCampaignCodesLike(db: AppDatabase, input: { campaignId: string; base: string }): Promise<string[]> {
    const rows = await db
      .select({ code: species.code })
      .from(species)
      .where(
        and(
          isNull(species.deletedAt),
          eq(species.campaignId, input.campaignId),
          or(eq(species.code, input.base), ilike(species.code, `${escapeLike(freeCodePrefix(input.base))}%`)),
        ),
      );

    return rows.map((row) => row.code);
  }

  /** Keeps two copies from taking the same free code of a campaign at the same time. */
  async lockCampaignCode(db: AppDatabase, campaignId: string, base: string): Promise<void> {
    await lockForKey(db, `species.campaignCode:${campaignId}:${base}`);
  }

  /** Keeps two transactions from giving global species the same code at the same time. */
  async lockSystemCode(db: AppDatabase, code: string): Promise<void> {
    await lockForKey(db, `species.code:${code}`);
  }

  async listPage(db: AppDatabase, filter: SpeciesListFilter): Promise<SpeciesPage> {
    const rows = await this.selectWithAsset(db)
      .where(
        and(
          isNull(species.deletedAt),
          filter.where,
          filter.creatureType?.length ? inArray(species.creatureType, [...filter.creatureType]) : undefined,
          filter.size?.length
            ? sql`exists (
                select 1 from jsonb_array_elements(
                  case when jsonb_typeof(${species.sizeOptions}) = 'array' then ${species.sizeOptions} else '[]'::jsonb end
                ) as size_option(value)
                where size_option.value ->> 'size' = any(${sql.param([...filter.size])}::text[]))`
            : undefined,
          filter.assetId ? eq(species.assetId, filter.assetId) : undefined,
          filter.variantAssetId
            ? sql`exists (select 1 from ${speciesVariants} where ${speciesVariants.speciesId} = ${species.id}
                and ${speciesVariants.assetId} = ${filter.variantAssetId} and ${speciesVariants.deletedAt} is null)`
            : undefined,
          filter.search
            ? or(
                titleContains(filter.search),
                ilike(species.code, `%${escapeLike(filter.search)}%`),
              )
            : undefined,
          ascendingAfter(filter.cursor, decodeStringCursor, shownTitle(), species.id),
        ),
      )
      .orderBy(asc(shownTitle()), asc(species.id))
      .limit(filter.limit + 1);

    return { items: rows.slice(0, filter.limit), hasMore: rows.length > filter.limit };
  }

  // ---------------------------------------------------------------------------
  // Variants
  // ---------------------------------------------------------------------------

  async findVariantById(db: AppDatabase, variantId: string): Promise<SpeciesVariantWithAsset | null> {
    const [row] = await this.selectVariantWithAsset(db).where(
      and(eq(speciesVariants.id, variantId), isNull(speciesVariants.deletedAt)),
    );

    return row ?? null;
  }

  async findVariantsByAssetIds(
    db: AppDatabase,
    assetIds: readonly string[],
  ): Promise<Map<string, SpeciesVariantWithAsset>> {
    if (assetIds.length === 0) {
      return new Map();
    }

    const rows = await this.selectVariantWithAsset(db).where(
      and(inArray(speciesVariants.assetId, [...new Set(assetIds)]), isNull(speciesVariants.deletedAt)),
    );

    return new Map(rows.map((row) => [row.variant.assetId, row]));
  }

  /** All variants of the species, archived ones included; a species has few of them. */
  async listVariants(db: AppDatabase, speciesId: string): Promise<SpeciesVariantWithAsset[]> {
    return this.selectVariantWithAsset(db)
      .where(and(eq(speciesVariants.speciesId, speciesId), isNull(speciesVariants.deletedAt)))
      .orderBy(asc(speciesVariants.displayOrder), asc(speciesVariants.code), asc(speciesVariants.id));
  }

  /**
   * Feature asset ids that active released custom species and variants of the campaign grant or
   * target. A variant only counts while its species is active and released as well, since players
   * reach variants through their species. Read straight from the stored json, so a definition that
   * no longer parses cannot break what players see elsewhere.
   */
  /** Released content's references as a select of text `id` (for `AssetsService.campaignAssetsAmong`). */
  releasedReferencedIdsQuery(campaignId: string): SQL {
    return this.releasedGrantValuesQuery(
      campaignId,
      (column) => sql`
        cross join lateral (
          select jsonb_path_query(${column}, '$[*].featureAssetId') #>> '{}'
          union all
          select jsonb_path_query(${column}, '$[*].targetFeatureAssetId') #>> '{}'
        ) as ids(id)
      `,
    );
  }

  /** Values released species and variants bind by hand (any content), as a select of text `id`. */
  releasedBoundIdsQuery(campaignId: string): SQL {
    return this.releasedGrantValuesQuery(
      campaignId,
      (column) => sql`
        cross join lateral (
          select jsonb_path_query(
            ${column},
            '$[*].bindings[*] ? (@.bindingSource == "STATIC" && @.staticValue.type() == "string").staticValue'
          ) #>> '{}'
        ) as ids(id)
      `,
      // Bound values may be free text; only ids can be assets.
      sql`and ids.id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'`,
    );
  }

  /** `ids` read from the grants of released species and their released variants. */
  private releasedGrantValuesQuery(campaignId: string, referencedIds: (column: AnyColumn) => SQL, also: SQL = sql``): SQL {
    const released = (asset: { deletedAt: AnyColumn; status: AnyColumn; releasedToPlayers: AnyColumn }) =>
      sql`${asset.deletedAt} is null and ${asset.status} = 'ACTIVE' and ${asset.releasedToPlayers} = true`;
    const speciesAsset = alias(assets, "species_asset");
    return sql`
      select ids.id
      from ${species}
      join ${assets} on ${assets.id} = ${species.assetId}
      ${referencedIds(species.featureGrants)}
      where ${species.deletedAt} is null
        and ${species.campaignId} = ${campaignId}
        and ${released(assets)}
        and ids.id is not null
        ${also}
      union
      select ids.id
      from ${speciesVariants}
      join ${assets} on ${assets.id} = ${speciesVariants.assetId}
      join ${species} on ${species.id} = ${speciesVariants.speciesId} and ${species.deletedAt} is null
      join ${assets} as ${sql.identifier("species_asset")} on ${speciesAsset.id} = ${species.assetId}
      ${referencedIds(speciesVariants.featureGrants)}
      where ${speciesVariants.deletedAt} is null
        and ${speciesVariants.campaignId} = ${campaignId}
        and ${released(assets)}
        and ${released(speciesAsset)}
        and ids.id is not null
        ${also}
    `;
  }

  /**
   * Custom variants of the campaign that count as released (`releasedWith`), as a select of `id`:
   * active ones of an active released species, unless kept to the game master (the variant's own
   * release off, "Nur SL"). Releasing the species releases its variants with it.
   */
  releasedVariantIdsQuery(campaignId: string): SQL {
    const speciesAsset = alias(assets, "species_asset");
    return sql`
      select ${assets.id} as id
      from ${speciesVariants}
      join ${assets} on ${assets.id} = ${speciesVariants.assetId}
      join ${species} on ${species.id} = ${speciesVariants.speciesId} and ${species.deletedAt} is null
      join ${assets} as ${sql.identifier("species_asset")} on ${speciesAsset.id} = ${species.assetId}
      where ${speciesVariants.deletedAt} is null
        and ${speciesVariants.campaignId} = ${campaignId}
        and ${assets.deletedAt} is null and ${assets.status} = 'ACTIVE' and ${assets.releasedToPlayers} = true
        and ${speciesAsset.deletedAt} is null and ${speciesAsset.status} = 'ACTIVE'
        and ${speciesAsset.releasedToPlayers} = true
    `;
  }

  private selectWithAsset(db: AppDatabase) {
    return translatedContent(
      db,
      db
        .select({ species, asset: assets })
        .from(species)
        .innerJoin(assets, and(eq(assets.id, species.assetId), isNull(assets.deletedAt))),
    );
  }

  private selectVariantWithAsset(db: AppDatabase) {
    return translatedContent(
      db,
      db
        .select({ variant: speciesVariants, asset: assets, speciesAssetId: species.assetId })
        .from(speciesVariants)
        .innerJoin(assets, and(eq(assets.id, speciesVariants.assetId), isNull(assets.deletedAt)))
        .innerJoin(species, eq(species.id, speciesVariants.speciesId)),
    );
  }
}
