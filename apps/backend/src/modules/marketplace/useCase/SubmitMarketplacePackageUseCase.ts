import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { CreateMarketplacePackageDto } from "#src/modules/marketplace/domain/dto/CreateMarketplacePackageDto";
import {
  type ResponseOwnMarketplacePackageDto,
  toOwnMarketplacePackageResponse,
} from "#src/modules/marketplace/domain/dto/ResponseMarketplacePackageDto";
import type { MarketplaceService } from "#src/modules/marketplace/service/MarketplaceService";

/** Submits a new package or a new version of an own one from the campaign; the worker builds its file. */
export class SubmitMarketplacePackageUseCase {
  constructor(
    private readonly service: MarketplaceService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; command: CreateMarketplacePackageDto },
  ): Promise<ResponseOwnMarketplacePackageDto> {
    const actorId = await this.campaigns.requireActorId(context);
    const submitted = await this.service.submit(actorId, input.campaignId, input.command, new Date());
    const versions = await this.service.repository.listVersions(this.service.db, [submitted.package.id]);

    return toOwnMarketplacePackageResponse(submitted.package, versions, true, await this.service.coverLinks(versions));
  }
}
