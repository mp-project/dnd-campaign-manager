import { sql } from "drizzle-orm";

import type { AppDatabase } from "#core/db/pool";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsModuleDependencies } from "#src/modules/assets/index";
import type { RequestSearchQueryDto } from "#src/modules/search/domain/dto/RequestSearchDto";
import type { ResponseSearchDto } from "#src/modules/search/domain/dto/ResponseSearchDto";
import type { SearchRepository } from "#src/modules/search/domain/repository/SearchRepository";

/**
 * Searches the content a member may read in the campaign: its own content and the global content
 * that fits its ruleset, players only what was shared or released to them (`ContentAccess.searchWhere`).
 * Names first, then tags, then summaries.
 */
export class SearchCampaignUseCase {
  constructor(
    private readonly db: AppDatabase,
    private readonly repository: SearchRepository,
    private readonly assets: AssetsModuleDependencies,
  ) {}

  async execute(context: RequestContext, campaignId: string, query: RequestSearchQueryDto): Promise<ResponseSearchDto> {
    const access = await this.assets.service.access(context, campaignId);
    const facet =
      query.facet && query.types?.length === 1
        ? (this.assets.service.searchFacetWhere(query.types[0]!, query.facet) ?? sql`false`)
        : undefined;
    const hits = await this.repository.search(this.db, {
      campaignId,
      readable: access.searchWhere(query.language),
      q: query.q,
      types: query.types,
      facet,
      limit: query.limit,
    });
    const facets = await this.assets.service.searchFacetsOf(hits, this.db);

    return { items: hits.map((hit) => ({ ...hit, facet: facets.get(hit.id) ?? null })) };
  }
}
