import type { RequestContext } from "#core/http/requestContext";
import type {
  LookupAssetsDto,
  ResponseLookupAssetsDto,
} from "#src/modules/assets/domain/dto/LookupAssetsDto";
import type { AssetsService } from "#src/modules/assets/service/AssetsService";

/**
 * Names and kinds of mentioned content, for mentions in texts (`MENTION_RESOLVER`): only what the
 * viewer may read (`READ`), so a mention of hidden or deleted content looks the same as one of gone
 * content.
 */
export class LookupCampaignAssetsUseCase {
  constructor(private readonly service: AssetsService) {}

  async execute(context: RequestContext, campaignId: string, input: LookupAssetsDto): Promise<ResponseLookupAssetsDto> {
    const access = await this.service.access(context, campaignId);
    const rows = await this.service.repository.findByIds(this.service.db, [...new Set(input.ids)]);
    const readable = await access.filter("READ", rows);
    const facets = await this.service.searchFacetsOf(readable, this.service.db);

    return {
      items: readable.map((asset) => ({
        id: asset.id,
        assetType: asset.assetType,
        name: asset.title,
        summary: asset.summary,
        status: asset.status,
        facet: facets.get(asset.id) ?? null,
      })),
    };
  }
}
