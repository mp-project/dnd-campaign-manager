import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { createStandardListResponse } from "#core/http/listResponse";
import type { RequestMarketplacePackageListQueryDto } from "#src/modules/marketplace/domain/dto/RequestMarketplacePackageDto";
import {
  type ResponseMarketplacePackageListDto,
  toMarketplacePackageListItem,
} from "#src/modules/marketplace/domain/dto/ResponseMarketplacePackageDto";
import type { MarketplaceService } from "#src/modules/marketplace/service/MarketplaceService";

/** The packages others published and reviewers approved, one page in the order asked for. */
export class ListMarketplacePackagesUseCase {
  constructor(
    private readonly service: MarketplaceService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext, query: RequestMarketplacePackageListQueryDto): Promise<ResponseMarketplacePackageListDto> {
    const actorId = await this.campaigns.requireActorId(context);
    const { rows, nextCursor } = await this.service.list(query);
    const covers = await this.service.coverLinks(
      rows.map((row) => ({ id: row.listedVersionId ?? "", coverKey: row.coverKey, pictures: row.firstPicture ? [row.firstPicture] : [] })),
    );
    const usedIn = await this.service.usedIn(actorId, rows.map((row) => row.id));

    return createStandardListResponse({
      data: rows.map((row) => toMarketplacePackageListItem(row, covers, usedIn)),
      limit: query.limit,
      nextCursor,
    });
  }
}
