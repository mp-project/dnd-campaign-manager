import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import {
  type ResponseMarketplacePackageDto,
  toMarketplacePackageResponse,
} from "#src/modules/marketplace/domain/dto/ResponseMarketplacePackageDto";
import type { MarketplaceService } from "#src/modules/marketplace/service/MarketplaceService";

/** A listed package's page; 404 for packages others can't see. */
export class GetMarketplacePackageUseCase {
  constructor(
    private readonly service: MarketplaceService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext, input: { packageId: string }): Promise<ResponseMarketplacePackageDto> {
    const actorId = await this.campaigns.requireActorId(context);
    const found = await this.service.get(input.packageId, actorId);

    const covers = await this.service.coverLinks([found.listed]);
    const pictures = await this.service.pictureLinks(found.listed);
    const usedIn = await this.service.usedIn(actorId, [found.row.id]);

    return toMarketplacePackageResponse(found.row, found.listed, found.approved, found.viewer, covers, found.publishers, pictures, usedIn);
  }
}
