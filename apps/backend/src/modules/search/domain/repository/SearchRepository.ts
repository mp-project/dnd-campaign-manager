import { and, eq, inArray, isNull, or, type SQL, sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import { escapeLike } from "#core/db/escapeLike";
import { assets } from "#src/modules/assets/domain/entities/AssetsTable";
import type { SearchResultDto } from "#src/modules/search/domain/dto/ResponseSearchDto";
import { assetTags, tags } from "#src/modules/tags/domain/entities/TagsTable";

/** Lowercase without accents, the same expression the search indexes are built on. */
const folded = (value: SQL | typeof assets.title | typeof tags.name) => sql`lower(immutable_unaccent(${value}))`;

/**
 * The search over content. `readable` is the viewer's rule from `ContentAccess.searchWhere`; this
 * repository only matches and ranks, it never decides rights. One query, so hidden content costs no
 * extra work and can't be told apart by time.
 */
export class SearchRepository {
  async search(
    db: AppDatabase,
    params: { campaignId: string; readable: SQL; q: string; types?: string[] | undefined; facet?: SQL | undefined; limit: number },
  ): Promise<Omit<SearchResultDto, "facet">[]> {
    if (!params.q) {
      const rows = await db
        .select({
          id: assets.id,
          assetType: assets.assetType,
          name: assets.title,
          summary: assets.summary,
          status: assets.status,
          scope: assets.scope,
        })
        .from(assets)
        .where(and(isNull(assets.deletedAt), params.readable, this.typesWhere(params.types), params.facet))
        .orderBy(assets.title, assets.id)
        .limit(params.limit);

      return rows.map((row) => ({ ...row, matched: "none" as const }));
    }

    const term = folded(sql`${params.q}`);
    const contains = sql`'%' || ${folded(sql`${escapeLike(params.q)}`)} || '%'`;
    const startsWith = sql`${folded(sql`${escapeLike(params.q)}`)} || '%'`;
    const name = folded(assets.title);

    const inName = sql`${name} like ${contains}`;
    const nameStart = sql`${name} like ${startsWith}`;
    // Typos and word forms: pg_trgm's word similarity of the term to a part of the name.
    const similar = sql`${term} <% ${name}`;
    const inSummary = sql`${folded(sql`coalesce(${assets.summary}, '')`)} like ${contains}`;
    // The tagged ids as an array, so every part of the filter can use an index (name and summary:
    // trigram indexes, tags: the tag-name index, then the primary key) instead of a scan of all
    // readable content. Tags belong to one campaign and only its assets carry them (global assets
    // can't be tagged), so only this campaign's tags can match.
    const inTag = sql`${assets.id} = any(array(${db
      .select({ assetId: assetTags.assetId })
      .from(assetTags)
      .innerJoin(tags, eq(tags.id, assetTags.tagId))
      .where(
        and(
          eq(tags.campaignId, params.campaignId),
          isNull(assetTags.deletedAt),
          isNull(tags.deletedAt),
          sql`${folded(tags.name)} like ${contains}`,
        ),
      )}))`;
    const rank = sql<number>`case when ${nameStart} then 0 when ${inName} then 1 when ${similar} then 2 when ${inTag} then 3 else 4 end`;

    const rows = await db
      .select({
        id: assets.id,
        assetType: assets.assetType,
        name: assets.title,
        summary: assets.summary,
        status: assets.status,
        scope: assets.scope,
        rank,
      })
      .from(assets)
      .where(
        and(
          isNull(assets.deletedAt),
          params.readable,
          this.typesWhere(params.types),
          params.facet,
          or(inName, similar, inSummary, inTag),
        ),
      )
      .orderBy(rank, sql`word_similarity(${term}, ${name}) desc`, assets.title, assets.id)
      .limit(params.limit);

    return rows.map(({ rank: found, ...row }) => ({
      ...row,
      matched: Number(found) <= 2 ? "name" : Number(found) === 3 ? "tag" : "summary",
    }));
  }

  private typesWhere(types: string[] | undefined): SQL | undefined {
    return types ? inArray(assets.assetType, types as (typeof assets.assetType.enumValues)[number][]) : undefined;
  }
}
