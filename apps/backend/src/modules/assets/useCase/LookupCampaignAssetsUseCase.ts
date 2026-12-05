import type { RequestContext } from "#core/http/requestContext";
import type {
  LookupAssetsDto,
  ResponseLookupAssetsDto,
} from "#src/modules/assets/domain/dto/LookupAssetsDto";
import type { AssetsService } from "#src/modules/assets/service/AssetsService";

/**
 * Names and kinds of referenced content, for mentions in texts (`MENTION_RESOLVER`) and reference
 * fields: what the viewer may read (`READ`); the rest as unavailable with the reason
 * `ContentAccess.unavailableReason` allows, so hidden and deleted content look the same.
 */
export class LookupCampaignAssetsUseCase {
  constructor(private readonly service: AssetsService) {}

  async execute(context: RequestContext, campaignId: string, input: LookupAssetsDto): Promise<ResponseLookupAssetsDto> {
    const access = await this.service.access(context, campaignId);
    const ids = [...new Set(input.ids)];
    const rows = await this.service.repository.findByIds(this.service.db, ids);
    const readable = await access.filter("READ", rows);
    const readableIds = new Set(readable.map((asset) => asset.id));
    const byId = new Map(rows.map((asset) => [asset.id, asset]));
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
      unavailable: ids
        .filter((id) => !readableIds.has(id))
        .map((id) => ({
          id,
          available: false as const,
          reason: access.unavailableReason(byId.get(id), (assetType) => this.service.isReleasable(assetType)),
        })),
    };
  }
}
