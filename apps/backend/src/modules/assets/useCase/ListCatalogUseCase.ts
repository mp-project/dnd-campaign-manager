import type { RequestContext } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";
import type { AssetType } from "#src/modules/assets/domain/dto/BaseAssetDto";
import type { RequestAssetDto } from "#src/modules/assets/domain/dto/RequestAssetDto";
import {
  type ResponseAssetListDto,
  toAssetListResponse,
} from "#src/modules/assets/domain/dto/ResponseAssetDto";
import { AssetsService } from "#src/modules/assets/service/AssetsService";

/** The global catalog of one kind: the administrators' (an empty list for everybody else). */
export class ListCatalogUseCase {
  constructor(private readonly assetsService: AssetsService) {}

  async execute(
    context: RequestContext,
    assetType: AssetType,
    query: RequestAssetDto["catalogQuery"],
  ): Promise<ResponseAssetListDto> {
    this.assetsService.assertAuthenticated(context);

    if (!isSysAdminRole(context.systemRole)) {
      return toAssetListResponse({ page: { items: [], hasMore: false }, view: "PLAYER", limit: query.limit });
    }

    const page = await this.assetsService.repository.listCatalog(this.assetsService.db, {
      assetType,
      rulesetId: query.ruleset ?? null,
      search: query.search,
      limit: query.limit,
      cursor: query.cursor,
    });

    return toAssetListResponse({
      page,
      view: "FULL",
      limit: query.limit,
    });
  }
}
