import type { RequestContext } from "#core/http/requestContext";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { type ResponseCampaignImportDto, toCampaignImportResponse } from "#src/modules/import-export/index";
import type { AdoptMarketplacePackageDto } from "#src/modules/marketplace/domain/dto/AdoptMarketplacePackageDto";
import type { MarketplaceService } from "#src/modules/marketplace/service/MarketplaceService";

/**
 * Adopts a content package into the campaign: an import of its listed version, checked by the
 * worker and confirmed through the campaign's import routes like an uploaded file.
 */
export class AdoptMarketplacePackageUseCase {
  constructor(
    private readonly service: MarketplaceService,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; command: AdoptMarketplacePackageDto },
  ): Promise<ResponseCampaignImportDto> {
    const actorId = await this.campaigns.requireActorId(context);
    const row = await this.service.adopt({ packageId: input.command.packageId, actorId, campaignId: input.campaignId, now: new Date() });

    return toCampaignImportResponse(row);
  }
}
