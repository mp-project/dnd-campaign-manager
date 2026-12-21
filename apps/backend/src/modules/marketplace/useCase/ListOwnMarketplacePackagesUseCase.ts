import { isSysAdminRole } from "#core/permissions/roles";
import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import {
  type ResponseOwnMarketplacePackageListDto,
  toOwnMarketplacePackageResponse,
} from "#src/modules/marketplace/domain/dto/ResponseMarketplacePackageDto";
import type { MarketplaceService } from "#src/modules/marketplace/service/MarketplaceService";

/** The account's packages with every version and how their reviews went, its plan's limit and its storage. */
export class ListOwnMarketplacePackagesUseCase {
  constructor(
    private readonly service: MarketplaceService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext): Promise<ResponseOwnMarketplacePackageListDto> {
    const actorId = await this.campaigns.requireActorId(context);
    const packages = await this.service.listOwn(actorId, isSysAdminRole(context.systemRole));
    const covers = await this.service.coverLinks(packages.flatMap(({ versions }) => versions));

    return {
      // Only active accounts make requests, so the author is active.
      data: packages.map(({ row, versions }) => toOwnMarketplacePackageResponse(row, versions, true, covers)),
      usage: await this.service.limitOf(actorId),
      storage: await this.service.storageOf(actorId),
    };
  }
}
