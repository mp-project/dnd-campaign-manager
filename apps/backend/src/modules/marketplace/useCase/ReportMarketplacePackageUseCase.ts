import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { ReportMarketplacePackageDto } from "#src/modules/marketplace/domain/dto/ReportMarketplacePackageDto";
import type { MarketplaceService } from "#src/modules/marketplace/service/MarketplaceService";

/** Reports a listed package to the reviewers, once per account. */
export class ReportMarketplacePackageUseCase {
  constructor(
    private readonly service: MarketplaceService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext, input: { packageId: string; command: ReportMarketplacePackageDto }): Promise<void> {
    const actorId = await this.campaigns.requireActorId(context);

    await this.service.report(input.packageId, actorId, input.command, new Date());
  }
}
